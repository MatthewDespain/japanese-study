import { isCardSuspended } from '../metadata/cardMetadata'
import { DEFAULT_DAILY_LIMITS, DEFAULT_SM2_CONFIG, getScheduler, REVIEW_RATINGS } from '../scheduling'
import type { DailyStudyLimits, RatingPreviews, ReviewRating, Sm2State } from '../scheduling'
import { canUseDailyLimit, dailyBucket, localReviewDay, validateDailyLimits } from '../scheduling/eligibility/dailyLimits'
import type { DailyUsage } from '../scheduling/eligibility/dailyLimits'
import type { DailyUsageRecord, ReviewHistoryRecord, StudySettingsRecord } from '../../storage/repository/contracts'
import { canonicalJson } from '../../storage/repository/indexeddb/requestDigest'
import { sm2HistoryCount } from '../../storage/repository/sm2Records'
import type { Sm2CardRecord } from '../../storage/repository/sm2Records'

const scheduler = getScheduler('sm2')
const config = DEFAULT_SM2_CONFIG
const validInteger = (value: number) => Number.isSafeInteger(value) && value >= 0
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b)

export interface Sm2ReviewDay {
  readonly day: string
  readonly storedUsage: DailyUsageRecord | null
  readonly limits: DailyStudyLimits
}

export interface Sm2ReviewPreview {
  readonly cardId: string
  readonly revision: string
  readonly day: string
  readonly at: number
  readonly ratings: RatingPreviews<Sm2State>
}

export interface Sm2ReviewChange<C extends Sm2CardRecord> {
  readonly day: string
  readonly before: C
  readonly after: C
  readonly event: ReviewHistoryRecord
  readonly usageBefore: DailyUsageRecord | null
  readonly usageAfter: DailyUsageRecord | null
}

/** Native SM-2 record transition shared by structured study modules.
 * A feature label only affects diagnostic messages. No storage writes. */
export function createStructuredSm2Review<C extends Sm2CardRecord>(label: string) {
  /** The indexed dueAt is the sole timestamp; reconstruct the scheduler state
   * without duplicating it in storage or translating the approved algorithm. */
  function schedulingState(card: C): Sm2State {
    return { ...card.scheduling, dueAt: card.dueAt }
  }

  function validateDailyUsage(record: DailyUsageRecord, day: string): void {
    if (record.id !== day || Object.keys(record).sort().join() !== 'id,newCards,reviewCards' ||
      !validInteger(record.newCards) || !validInteger(record.reviewCards)) throw new Error(`Invalid ${label} daily usage.`)
  }

  function createReviewDay(now: number, storedUsage: DailyUsageRecord | null, settings?: Pick<StudySettingsRecord, 'dailyLimits'>): Sm2ReviewDay {
    if (!validInteger(now)) throw new Error('Invalid review timestamp.')
    const day = localReviewDay(now)
    if (storedUsage !== null) validateDailyUsage(storedUsage, day)
    const limits = settings?.dailyLimits ?? DEFAULT_DAILY_LIMITS
    validateDailyLimits(limits)
    return { day, storedUsage: storedUsage === null ? null : { ...storedUsage }, limits: { ...limits } }
  }

  function reviewUsage(context: Sm2ReviewDay, now: number): DailyUsage {
    if (context.day !== localReviewDay(now) || !validInteger(now)) throw new Error(`${label} review day changed. Refresh review availability.`)
    validateDailyLimits(context.limits)
    if (context.storedUsage !== null) validateDailyUsage(context.storedUsage, context.day)
    return { newCards: context.storedUsage?.newCards ?? 0, reviewCards: context.storedUsage?.reviewCards ?? 0 }
  }

  /** Candidate semantics match Vocabulary: eligibility does not reserve a slot
   * per card. The limit is checked again at every actual rating. Learning and
   * relearning may continue when both daily allowances are exhausted. */
  function isReviewEligible(card: C, now: number, usage: DailyUsage, limits: DailyStudyLimits): boolean {
    return !isCardSuspended(card) && card.dueAt <= now && canUseDailyLimit(card.scheduling.stage, usage, limits)
  }

  function previewReview(card: C, context: Sm2ReviewDay, now: number): Sm2ReviewPreview {
    const usage = reviewUsage(context, now)
    if (!isReviewEligible(card, now, usage, context.limits)) throw new Error('Card is suspended, not due, or daily limit reached.')
    return { cardId: card.id, revision: canonicalJson(card), day: context.day, at: now,
      ratings: scheduler.preview(schedulingState(card), { now, seed: card.id }, config) }
  }

  /** Pure transition. The repository command must re-read the target
   * card, current daily usage/settings and event identity at its pinned revision,
   * then atomically persist the returned records. No UI or storage writes here. */
  function applyReview(card: C, context: Sm2ReviewDay, preview: Sm2ReviewPreview, rating: ReviewRating, now: number, eventId: string): Sm2ReviewChange<C> {
    if (!REVIEW_RATINGS.includes(rating) || !eventId.trim() || eventId.trim() !== eventId ||
      !validInteger(now) || !validInteger(preview.at) || now < preview.at || preview.day !== context.day ||
      card.id !== preview.cardId) throw new Error(`Invalid or stale ${label} review submission.`)
    const current = previewReview(card, context, now)
    if (current.revision !== preview.revision ||
      current.ratings[rating].state.intervalMinutes !== preview.ratings[rating]?.state.intervalMinutes) {
      throw new Error('Review changed; reveal a fresh preview before rating.')
    }
    const before = structuredClone(card)
    const state = schedulingState(before)
    const next = scheduler.rate(state, rating, { now, seed: before.id }, config).state
    if (!validInteger(next.reviewCount)||!validInteger(sm2HistoryCount(before)+1)) throw new Error('Invalid review sequence.')
    const { dueAt, ...scheduling } = next
    const after = { ...before, dueAt, scheduling }
    const event: ReviewHistoryRecord = {
      id: eventId, cardId: before.id, sequence: sm2HistoryCount(before), timestamp: now,
      rating, mode: 'scheduled', intervalBefore: state.intervalMinutes, intervalAfter: next.intervalMinutes,
      stageBefore: state.stage, stageAfter: next.stage, schedulerId: scheduler.id, schedulerVersion: scheduler.version,
    }
    const usageBefore = context.storedUsage === null ? null : { ...context.storedUsage }
    const bucket = dailyBucket(state.stage)
    const usage = reviewUsage(context, now)
    if (bucket) usage[bucket]++
    if (!validInteger(usage.newCards) || !validInteger(usage.reviewCards)) throw new Error('Invalid daily usage increment.')
    // A learning/relearning encounter does not create a redundant zero row.
    const usageAfter = bucket ? { id: context.day, ...usage } : usageBefore
    return { day: context.day, before, after, event, usageBefore, usageAfter }
  }

  /** Check the serialized transition before commit/undo. This is deliberately
   * independent of the current time zone: undo restores the recorded day key. */
  function validateReviewChange(change: Sm2ReviewChange<C>): void {
    const {before,after,event,day,usageBefore,usageAfter}=change
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||event.cardId!==before.id||event.sequence!==sm2HistoryCount(before)||
        event.mode!=='scheduled'||event.schedulerId!==scheduler.id||event.schedulerVersion!==scheduler.version||
        event.stageBefore!==before.scheduling.stage||event.intervalBefore!==before.scheduling.intervalMinutes||
        !REVIEW_RATINGS.includes(event.rating)||isCardSuspended(before))throw new Error(`Invalid ${label} review transition.`)
    const {dueAt,...scheduling}=scheduler.rate(schedulingState(before),event.rating,{now:event.timestamp,seed:before.id},config).state
    if(!same(after,{...before,dueAt,scheduling})||event.intervalAfter!==scheduling.intervalMinutes||event.stageAfter!==scheduling.stage)
      throw new Error(`Invalid ${label} review result.`)
    if(usageBefore)validateDailyUsage(usageBefore,day)
    if(usageAfter)validateDailyUsage(usageAfter,day)
    const bucket=dailyBucket(before.scheduling.stage)
    const expected={id:day,newCards:usageBefore?.newCards??0,reviewCards:usageBefore?.reviewCards??0}
    if(bucket)expected[bucket]++
    if(!same(usageAfter,bucket?expected:usageBefore))throw new Error(`Invalid ${label} review counter change.`)
  }

  /** Undo is an exact inverse, not a scheduler recalculation. Compare the
   * committed card, original-day counter and exact persisted event first.
   * The repository additionally guards the receipt revision and deletes only
   * the verified event. No changes are returned if any record diverged. */
  function undoReview(current: C, usage: DailyUsageRecord | null, event: ReviewHistoryRecord, change: Sm2ReviewChange<C>) {
    if (!same(current, change.after) || !same(usage, change.usageAfter) || !same(event, change.event)) {
      throw new Error(`${label} review can no longer be undone.`)
    }
    return { card: structuredClone(change.before), usage: change.usageBefore === null ? null : { ...change.usageBefore }, deleteEventId: event.id }
  }
  return { schedulingState, validateDailyUsage, createReviewDay, reviewUsage, isReviewEligible, previewReview, applyReview, validateReviewChange, undoReview }
}
