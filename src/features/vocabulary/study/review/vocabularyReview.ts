import { isCardSuspended, validateCardMetadata } from '../../../../shared/study/metadata/cardMetadata'
import { DEFAULT_DAILY_LIMITS, DEFAULT_SM2_CONFIG, DAY_MINUTES, getScheduler, REVIEW_RATINGS } from '../../../../shared/study/scheduling'
import type { ReviewRating, Sm2State, RatingPreviews, ReviewStage } from '../../../../shared/study/scheduling'
import { canUseDailyLimit, dailyBucket, localReviewDay, validateDailyLimits } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import type { DailyUsage } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import type { VocabularyCard, VocabularyData, ReviewRecord } from '../../types/vocab'

const scheduler = getScheduler('sm2')
const config = DEFAULT_SM2_CONFIG
const integer = (n: number) => Number.isSafeInteger(n) && n >= 0
const snapshot = (card: VocabularyCard) => JSON.stringify(card)
const scheduledHistory = (card: VocabularyCard) => card.history.filter(r => r.mode === 'scheduled')
export const vocabularyHistoryCount = (card: VocabularyCard) => card.historySummary?.count ?? card.history.length
export const historySummaryTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export function assertHistorySummaryCalendar(data: VocabularyData) {
  if (data.historySummaryTimeZone !== undefined && data.historySummaryTimeZone !== historySummaryTimeZone()) {
    throw new Error('Your time zone changed. Reload vocabulary before reviewing.')
  }
}

/** Infer legacy stage without changing any original card bytes or due dates. */
export function vocabularySchedulingState(card: VocabularyCard): Sm2State {
  if (!integer(card.dueAt) || !Number.isFinite(card.interval) || card.interval < 0 || !Number.isFinite(card.easeFactor) || !Array.isArray(card.history)) throw new Error('Invalid card scheduling data')
  if (![card.repetitions, card.totalReviews, card.correctReviews, card.incorrectReviews, card.consecutiveCorrect].every(integer)) throw new Error('Invalid card performance data')
  const saved = card.scheduling
  if (saved) {
    if (card.easeFactor < config.minimumEase || card.easeFactor > config.maximumEase || saved.schedulerId !== 'sm2' || saved.schedulerVersion !== 1 || !['new','learning','review','relearning'].includes(saved.stage) || !integer(saved.reviewCount) || !integer(saved.lapses) || typeof saved.isLeech !== 'boolean' || (saved.stage === 'learning' ? saved.learningStep !== 0 && saved.learningStep !== 1 : saved.learningStep !== null) || (saved.stage === 'relearning' ? !integer(saved.recoveryDays ?? -1) || (saved.recoveryDays ?? 0) < 1 : saved.recoveryDays !== null) || (saved.stage === 'new' ? card.interval !== 0 : card.interval <= 0) || (saved.stage === 'review' && card.interval < DAY_MINUTES)) throw new Error('Invalid or unsupported scheduler state')
    return { ...saved, dueAt: card.dueAt, intervalMinutes: card.interval, easeFactor: card.easeFactor }
  }
  if (card.historySummary) {
    if (!card.historySummary.inferredState) throw new Error('Missing inferred legacy scheduler state')
    return { ...card.historySummary.inferredState }
  }
  const history = scheduledHistory(card)
  const lastLapse = [...history].reverse().find(r => r.rating === 'again' && r.intervalBefore >= DAY_MINUTES)
  return inferLegacyVocabularySchedulingState(card, {
    scheduledCount: history.length,
    lapses: history.filter(r => r.rating === 'again' && r.intervalBefore >= DAY_MINUTES).length,
    lastLapseInterval: lastLapse?.intervalBefore ?? null,
    graduatedAfterLastLapse: lastLapse ? history.slice(history.indexOf(lastLapse)+1).some(r => r.intervalAfter >= DAY_MINUTES) : false,
  })
}

export interface LegacyHistoryFacts {
  scheduledCount: number
  lapses: number
  lastLapseInterval: number | null
  graduatedAfterLastLapse: boolean
}

/** The legacy inference formula is shared with bounded repository hydration. */
export function inferLegacyVocabularySchedulingState(card: VocabularyCard, facts: LegacyHistoryFacts): Sm2State {
  const { scheduledCount, lapses, lastLapseInterval, graduatedAfterLastLapse } = facts
  let stage: ReviewStage = card.interval >= DAY_MINUTES ? 'review' : card.interval > 0 || scheduledCount > 0 ? 'learning' : 'new'
  let recoveryDays: number | null = null
  if (stage === 'learning' && lastLapseInterval !== null && !graduatedAfterLastLapse) {
    stage = 'relearning'
    recoveryDays = Math.min(config.maximumDays, Math.max(config.minimumDays, Math.round(lastLapseInterval / DAY_MINUTES * config.lapseMultiplier)))
  }
  return { dueAt: card.dueAt, intervalMinutes: card.interval, stage, easeFactor: Math.min(config.maximumEase, Math.max(config.minimumEase, card.easeFactor)), reviewCount: scheduledCount, lapses, isLeech: lapses >= config.leechThreshold, learningStep: stage === 'learning' ? (card.interval <= 1 ? 0 : 1) : null, recoveryDays }
}

/** Persist only algorithm-specific fields here; existing dueAt/interval/ease remain canonical. */
export function schedulingMetadata(state: Sm2State): NonNullable<VocabularyCard['scheduling']> {
  return { schedulerId: 'sm2', schedulerVersion: 1, stage: state.stage, learningStep: state.learningStep, recoveryDays: state.recoveryDays, reviewCount: state.reviewCount, lapses: state.lapses, isLeech: state.isLeech }
}

export function dailyReviewUsage(data: VocabularyData, now: number): DailyUsage {
  assertHistorySummaryCalendar(data)
  const day = localReviewDay(now)
  const saved = data.reviewDays?.[day]
  if (saved !== undefined) {
    if (!integer(saved.newCards) || !integer(saved.reviewCards)) throw new Error('Invalid daily review usage')
    return { ...saved }
  }
  // Legacy history has no explicit stage. Infer new and graduated encounters.
  const usage = { newCards: 0, reviewCards: 0 }
  for (const card of data.cards) {
    if (card.historySummary) {
      const inferred = card.historySummary.fallbackUsage[day]
      if (inferred) {
        usage.newCards += inferred.newCards
        usage.reviewCards += inferred.reviewCards
      }
      continue
    }
    scheduledHistory(card).forEach((r, index) => {
      if (localReviewDay(r.timestamp) !== day) return
      const stage = r.stageBefore ?? (index === 0 && r.intervalBefore === 0 ? 'new' : r.intervalBefore >= DAY_MINUTES ? 'review' : 'learning')
      const bucket = dailyBucket(stage)
      if (bucket) usage[bucket]++
    })
  }
  return usage
}

export function eligibleVocabularyReviews(data: VocabularyData, now: number): VocabularyCard[] {
  const usage = dailyReviewUsage(data, now)
  const limits = data.dailyLimits ?? DEFAULT_DAILY_LIMITS
  validateDailyLimits(limits)
  const words = new Set(data.words.map(word => word.id))
  return data.cards.filter(card => {
    validateCardMetadata(card)
    return words.has(card.wordId) && !isCardSuspended(card) && card.dueAt <= now && canUseDailyLimit(vocabularySchedulingState(card).stage, usage, limits)
  })
}

/** Count the same eligible candidates as Review, across all vocabulary folders. */
export function countEligibleVocabularyReviews(data: VocabularyData, now: number): number {
  return new Set(eligibleVocabularyReviews(data, now).map(card => card.id)).size
}

export interface VocabularyReviewPreview {
  readonly cardId: string
  readonly revision: string
  readonly at: number
  readonly ratings: RatingPreviews<Sm2State>
}
export function previewVocabularyReview(data: VocabularyData, cardId: string, now: number): VocabularyReviewPreview {
  return previewWithUsage(data, cardId, now, dailyReviewUsage(data, now))
}

function previewWithUsage(data: VocabularyData, cardId: string, now: number, usage: DailyUsage): VocabularyReviewPreview {
  const card = data.cards.find(c => c.id === cardId)
  const limits = data.dailyLimits ?? DEFAULT_DAILY_LIMITS
  validateDailyLimits(limits)
  if (card) validateCardMetadata(card)
  const eligible = card && data.words.some(word => word.id === card.wordId) && !isCardSuspended(card) &&
    card.dueAt <= now && canUseDailyLimit(vocabularySchedulingState(card).stage, usage, limits) ? [card] : []
  return previewEligibleVocabularyReview(data, cardId, now, eligible)
}

/** Display-only callers may reuse an eligibility snapshot; submissions use the fresh path above. */
export function previewEligibleVocabularyReview(data: VocabularyData, cardId: string, now: number, eligible: readonly VocabularyCard[]): VocabularyReviewPreview {
  const card = eligible.find(c => c.id === cardId)
  if (!card || data.cards.filter(c => c.id === cardId).length !== 1) throw new Error('Card is missing, suspended, not due, or daily limit reached')
  return { cardId, revision: snapshot(card), at: now, ratings: scheduler.preview(vocabularySchedulingState(card), { now, seed: card.id }, config) }
}

export interface ReviewUndo {
  readonly before: VocabularyCard
  readonly after: VocabularyCard
  readonly day: string
  readonly bucket: ReturnType<typeof dailyBucket>
  readonly usageAfter: DailyUsage
  /** Deferred-history undo carries only the appended event. */
  readonly event?: ReviewRecord
}
export function applyVocabularyReview(data: VocabularyData, preview: VocabularyReviewPreview, rating: ReviewRating, now: number, recordId: string, hasReviewId = (id: string) => {
  if (data.cards.some(c => c.historySummary)) throw new Error('Deferred history requires a repository event-ID check')
  return data.cards.some(c => c.history.some(r => r.id === id))
}): { data: VocabularyData; undo: ReviewUndo } {
  if (!REVIEW_RATINGS.includes(rating) || !recordId.trim() || !integer(now) || now < preview.at || hasReviewId(recordId)) throw new Error('Invalid review submission')
  const usage = dailyReviewUsage(data, now)
  const current = previewWithUsage(data, preview.cardId, now, usage)
  if (current.revision !== preview.revision || current.ratings[rating].state.intervalMinutes !== preview.ratings[rating].state.intervalMinutes) throw new Error('Review changed; reveal a fresh preview before rating')
  const before = data.cards.find(c => c.id === preview.cardId)
  if (!before) throw new Error('Card no longer exists')
  const state = vocabularySchedulingState(before)
  const result = scheduler.rate(state, rating, { now, seed: before.id }, config)
  const next = result.state
  const record: ReviewRecord = { id: recordId, timestamp: now, rating, mode: 'scheduled', intervalBefore: before.interval, intervalAfter: next.intervalMinutes, stageBefore: state.stage, stageAfter: next.stage, schedulerId: scheduler.id, schedulerVersion: scheduler.version }
  const after: VocabularyCard = { ...before, dueAt: next.dueAt, interval: next.intervalMinutes, easeFactor: next.easeFactor, scheduling: schedulingMetadata(next), repetitions: result.correct ? before.repetitions+1 : 0, totalReviews: before.totalReviews+1, correctReviews: before.correctReviews+Number(result.correct), incorrectReviews: before.incorrectReviews+Number(!result.correct), consecutiveCorrect: result.correct ? before.consecutiveCorrect+1 : 0, lastReviewedAt: now, lastRating: rating, ...(
    before.historySummary
      ? { history: [], historySummary: { count: before.historySummary.count + 1, fallbackUsage: before.historySummary.fallbackUsage } }
      : { history: [...before.history, record] }
  ) }
  const day = localReviewDay(now), bucket = dailyBucket(state.stage)
  if (bucket) usage[bucket]++
  return { data: { ...data, cards: data.cards.map(c => c.id === after.id ? after : c), reviewDays: { ...data.reviewDays, [day]: usage } }, undo: { before, after, day, bucket, usageAfter: usage, ...(before.historySummary ? { event: record } : {}) } }
}

export function undoVocabularyReview(data: VocabularyData, undo: ReviewUndo): VocabularyData {
  const current = data.cards.find(c => c.id === undo.after.id)
  const usage = data.reviewDays?.[undo.day]
  if (!current || snapshot(current) !== snapshot(undo.after) || !usage || usage.newCards !== undo.usageAfter.newCards || usage.reviewCards !== undo.usageAfter.reviewCards) throw new Error('Review can no longer be undone')
  const restored = { ...usage }
  if (undo.bucket) restored[undo.bucket]--
  return { ...data, cards: data.cards.map(c => c.id === current.id ? undo.before : c), reviewDays: { ...data.reviewDays, [undo.day]: restored } }
}
