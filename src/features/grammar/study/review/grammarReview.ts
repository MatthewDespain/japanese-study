import { isCardSuspended } from '../../../../shared/study/metadata/cardMetadata'
import { DEFAULT_DAILY_LIMITS, DEFAULT_SM2_CONFIG, getScheduler, REVIEW_RATINGS } from '../../../../shared/study/scheduling'
import type { DailyStudyLimits, RatingPreviews, ReviewRating, Sm2State } from '../../../../shared/study/scheduling'
import { canUseDailyLimit, dailyBucket, localReviewDay, validateDailyLimits } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import type { DailyUsage } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import type { DailyUsageRecord, ReviewHistoryRecord } from '../../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import { grammarHistoryCount } from '../../storage/grammarRecords'
import type { GrammarCardRecord, GrammarSettingsRecord } from '../../storage/grammarRecords'

const scheduler = getScheduler('sm2')
const config = DEFAULT_SM2_CONFIG
const validInteger = (value: number) => Number.isSafeInteger(value) && value >= 0
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b)

/** The indexed dueAt is the sole timestamp; reconstruct the scheduler state
 * without duplicating it in storage or translating the approved algorithm. */
export function grammarSchedulingState(card: GrammarCardRecord): Sm2State {
  return { ...card.scheduling, dueAt: card.dueAt }
}

export interface GrammarReviewDay {
  readonly day: string
  readonly storedUsage: DailyUsageRecord | null
  readonly limits: DailyStudyLimits
}

export function validateGrammarDailyUsage(record: DailyUsageRecord, day: string): void {
  if (record.id !== day || Object.keys(record).sort().join() !== 'id,newCards,reviewCards' ||
    !validInteger(record.newCards) || !validInteger(record.reviewCards)) throw new Error('Invalid Grammar daily usage.')
}

export function createGrammarReviewDay(now: number, storedUsage: DailyUsageRecord | null, settings?: GrammarSettingsRecord): GrammarReviewDay {
  if (!validInteger(now)) throw new Error('Invalid review timestamp.')
  const day = localReviewDay(now)
  if (storedUsage !== null) validateGrammarDailyUsage(storedUsage, day)
  const limits = settings?.dailyLimits ?? DEFAULT_DAILY_LIMITS
  validateDailyLimits(limits)
  return { day, storedUsage: storedUsage === null ? null : { ...storedUsage }, limits: { ...limits } }
}

export function grammarReviewUsage(context: GrammarReviewDay, now: number): DailyUsage {
  if (context.day !== localReviewDay(now) || !validInteger(now)) throw new Error('Grammar review day changed. Refresh review availability.')
  validateDailyLimits(context.limits)
  if (context.storedUsage !== null) validateGrammarDailyUsage(context.storedUsage, context.day)
  return { newCards: context.storedUsage?.newCards ?? 0, reviewCards: context.storedUsage?.reviewCards ?? 0 }
}

/** Candidate semantics match Vocabulary: eligibility does not reserve a slot
 * per card. The limit is checked again at every actual rating. Learning and
 * relearning may continue when both daily allowances are exhausted. */
export function isGrammarReviewEligible(card: GrammarCardRecord, now: number, usage: DailyUsage, limits: DailyStudyLimits): boolean {
  return !isCardSuspended(card) && card.dueAt <= now && canUseDailyLimit(card.scheduling.stage, usage, limits)
}

export interface GrammarReviewPreview {
  readonly cardId: string
  readonly revision: string
  readonly day: string
  readonly at: number
  readonly ratings: RatingPreviews<Sm2State>
}

export function previewGrammarReview(card: GrammarCardRecord, context: GrammarReviewDay, now: number): GrammarReviewPreview {
  const usage = grammarReviewUsage(context, now)
  if (!isGrammarReviewEligible(card, now, usage, context.limits)) throw new Error('Card is suspended, not due, or daily limit reached.')
  return { cardId: card.id, revision: canonicalJson(card), day: context.day, at: now,
    ratings: scheduler.preview(grammarSchedulingState(card), { now, seed: card.id }, config) }
}

export interface GrammarReviewChange {
  readonly day: string
  readonly before: GrammarCardRecord
  readonly after: GrammarCardRecord
  readonly event: ReviewHistoryRecord
  readonly usageBefore: DailyUsageRecord | null
  readonly usageAfter: DailyUsageRecord | null
}

/** Pure transition. The repository command must re-read the target
 * card, current daily usage/settings and event identity at its pinned revision,
 * then atomically persist the returned records. No UI or storage writes here. */
export function applyGrammarReview(card: GrammarCardRecord, context: GrammarReviewDay, preview: GrammarReviewPreview, rating: ReviewRating, now: number, eventId: string): GrammarReviewChange {
  if (!REVIEW_RATINGS.includes(rating) || !eventId.trim() || eventId.trim() !== eventId ||
    !validInteger(now) || !validInteger(preview.at) || now < preview.at || preview.day !== context.day ||
    card.id !== preview.cardId) throw new Error('Invalid or stale Grammar review submission.')
  const current = previewGrammarReview(card, context, now)
  if (current.revision !== preview.revision ||
    current.ratings[rating].state.intervalMinutes !== preview.ratings[rating]?.state.intervalMinutes) {
    throw new Error('Review changed; reveal a fresh preview before rating.')
  }
  const before = structuredClone(card)
  const state = grammarSchedulingState(before)
  const next = scheduler.rate(state, rating, { now, seed: before.id }, config).state
  if (!validInteger(next.reviewCount)||!validInteger(grammarHistoryCount(before)+1)) throw new Error('Invalid review sequence.')
  const { dueAt, ...scheduling } = next
  const after = { ...before, dueAt, scheduling }
  const event: ReviewHistoryRecord = {
    id: eventId, cardId: before.id, sequence: grammarHistoryCount(before), timestamp: now,
    rating, mode: 'scheduled', intervalBefore: state.intervalMinutes, intervalAfter: next.intervalMinutes,
    stageBefore: state.stage, stageAfter: next.stage, schedulerId: scheduler.id, schedulerVersion: scheduler.version,
  }
  const usageBefore = context.storedUsage === null ? null : { ...context.storedUsage }
  const bucket = dailyBucket(state.stage)
  const usage = grammarReviewUsage(context, now)
  if (bucket) usage[bucket]++
  if (!validInteger(usage.newCards) || !validInteger(usage.reviewCards)) throw new Error('Invalid daily usage increment.')
  // A learning/relearning encounter does not create a redundant zero row.
  const usageAfter = bucket ? { id: context.day, ...usage } : usageBefore
  return { day: context.day, before, after, event, usageBefore, usageAfter }
}

/** Check the serialized transition before commit/undo. This is deliberately
 * independent of the current time zone: undo restores the recorded day key. */
export function validateGrammarReviewChange(change: GrammarReviewChange): void {
  const {before,after,event,day,usageBefore,usageAfter}=change
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||event.cardId!==before.id||event.sequence!==grammarHistoryCount(before)||
      event.mode!=='scheduled'||event.schedulerId!==scheduler.id||event.schedulerVersion!==scheduler.version||
      event.stageBefore!==before.scheduling.stage||event.intervalBefore!==before.scheduling.intervalMinutes||
      !REVIEW_RATINGS.includes(event.rating)||isCardSuspended(before))throw new Error('Invalid Grammar review transition.')
  const {dueAt,...scheduling}=scheduler.rate(grammarSchedulingState(before),event.rating,{now:event.timestamp,seed:before.id},config).state
  if(!same(after,{...before,dueAt,scheduling})||event.intervalAfter!==scheduling.intervalMinutes||event.stageAfter!==scheduling.stage)
    throw new Error('Invalid Grammar review result.')
  if(usageBefore)validateGrammarDailyUsage(usageBefore,day)
  if(usageAfter)validateGrammarDailyUsage(usageAfter,day)
  const bucket=dailyBucket(before.scheduling.stage)
  const expected={id:day,newCards:usageBefore?.newCards??0,reviewCards:usageBefore?.reviewCards??0}
  if(bucket)expected[bucket]++
  if(!same(usageAfter,bucket?expected:usageBefore))throw new Error('Invalid Grammar review counter change.')
}

/** Undo is an exact inverse, not a scheduler recalculation. Compare the
 * committed card, original-day counter and exact persisted event first.
 * The repository additionally guards the receipt revision and delete only
 * the verified event. No changes are returned if any record diverged. */
export function undoGrammarReview(current: GrammarCardRecord, usage: DailyUsageRecord | null, event: ReviewHistoryRecord, change: GrammarReviewChange) {
  if (!same(current, change.after) || !same(usage, change.usageAfter) || !same(event, change.event)) {
    throw new Error('Grammar review can no longer be undone.')
  }
  return { card: structuredClone(change.before), usage: change.usageBefore === null ? null : { ...change.usageBefore }, deleteEventId: event.id }
}
