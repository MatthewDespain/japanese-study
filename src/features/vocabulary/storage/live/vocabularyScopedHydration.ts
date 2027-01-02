import { readRepositoryPages } from '../../../../shared/storage/repository/readPages'
import type { AsyncStudyRepository, ReviewHistoryRecord } from '../../../../shared/storage/repository/contracts'
import { encodeReviewHistory } from '../../../../shared/storage/repository/indexeddb/reviewCodec'
import { DAY_MINUTES } from '../../../../shared/study/scheduling'
import { dailyBucket, localReviewDay } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import type { DailyUsage } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import type { VocabularyHistorySummary } from '../../types/vocab'
import { historySummaryTimeZone, inferLegacyVocabularySchedulingState, vocabularySchedulingState } from '../../study/review/vocabularyReview'
import type { VocabularyRepositoryRecords } from '../migration/vocabularyMigration'
import { readVocabularyCore, VOCABULARY_SCOPE } from './vocabularyRepositorySession'

type Accumulator = {
  count: number
  fallbackUsage: Record<string, DailyUsage>
  firstScheduled?: { sequence: number; day: string; legacyNew: boolean }
  scheduledCount: number
  lapses: number
  lastLapseSequence: number
  lastLapseInterval: number | null
  lastGraduationSequence: number
}

function createAccumulator(): Accumulator {
  return { count: 0, fallbackUsage: {}, scheduledCount: 0, lapses: 0, lastLapseSequence: -1, lastLapseInterval: null, lastGraduationSequence: -1 }
}
function increment(acc: Accumulator, day: string, bucket: keyof DailyUsage) {
  const usage = acc.fallbackUsage[day] ??= { newCards: 0, reviewCards: 0 }
  usage[bucket]++
}
function accumulate(acc: Accumulator, event: ReviewHistoryRecord, savedDays: ReadonlySet<string>) {
  // Exact sequence validation, even for unexpected legacy counts or ID order.
  if (event.sequence !== acc.count) throw new Error('Invalid history sequence gap or duplicate.')
  acc.count++
  if (event.mode !== 'scheduled') return
  const day = localReviewDay(event.timestamp)
  acc.scheduledCount++
  if (!acc.firstScheduled || event.sequence < acc.firstScheduled.sequence) {
    acc.firstScheduled = { sequence: event.sequence, day, legacyNew: event.stageBefore === undefined && event.intervalBefore === 0 }
  }
  if (event.rating === 'again' && event.intervalBefore >= DAY_MINUTES) {
    acc.lapses++
    if (event.sequence > acc.lastLapseSequence) {
      acc.lastLapseSequence = event.sequence
      acc.lastLapseInterval = event.intervalBefore
    }
  }
  if (event.intervalAfter >= DAY_MINUTES) acc.lastGraduationSequence = Math.max(acc.lastGraduationSequence, event.sequence)
  if (!savedDays.has(day)) {
    const bucket = dailyBucket(event.stageBefore ?? (event.intervalBefore >= DAY_MINUTES ? 'review' : 'learning'))
    if (bucket) increment(acc, day, bucket)
  }
}

/** Core graph + bounded streaming history summaries. No event payloads are
 * retained in the live view or write-through cache. The compatibility pass
 * preserves exact legacy scheduler and missing-day usage semantics, and
 * validates ALL history rather than trusting lifetime review counters. */
export async function readScopedVocabulary(repo: AsyncStudyRepository<VocabularyRepositoryRecords>, scope=VOCABULARY_SCOPE) {
  const zone = historySummaryTimeZone()
  const core = await readVocabularyCore(repo,scope)
  const { revision, records, snapshot } = core
  const savedDays = new Set(records.dailyUsage.map(row => row.id))
  const byCard = new Map(snapshot.vocabulary.cards.map(card => [card.id, createAccumulator()]))
  let historyRows = 0
  let maxHistoryPage = 0
  for await (const page of readRepositoryPages(repo, scope, 'reviewHistory', { kind: 'byCardOrder' }, revision)) {
    maxHistoryPage = Math.max(maxHistoryPage, page.length)
    for (const event of page) {
      encodeReviewHistory(event)
      const acc = byCard.get(event.cardId)
      if (!acc) throw new Error('Orphan review event.')
      accumulate(acc, event, savedDays)
      historyRows++
    }
  }
  const cards = snapshot.vocabulary.cards.map(card => {
    const acc = byCard.get(card.id)!
    const count = acc.count
    const first = acc.firstScheduled
    if (first?.legacyNew && !savedDays.has(first.day)) increment(acc, first.day, 'newCards')
    const historySummary: VocabularyHistorySummary = {
      count, fallbackUsage: acc.fallbackUsage,
      ...(!card.scheduling ? { inferredState: inferLegacyVocabularySchedulingState(card, {
        scheduledCount: acc.scheduledCount, lapses: acc.lapses, lastLapseInterval: acc.lastLapseInterval,
        graduatedAfterLastLapse: acc.lastGraduationSequence > acc.lastLapseSequence
      }) } : {})
    }
    const scoped = { ...card, historySummary }
    vocabularySchedulingState(scoped)
    return scoped
  })
  if (zone !== historySummaryTimeZone()) throw new Error('Time zone changed during vocabulary loading. Reload to retry.')
  return {
    revision, records,
    snapshot: { ...snapshot, vocabulary: { ...snapshot.vocabulary, cards, historySummaryTimeZone: zone } },
    metrics: { historyRows, maxHistoryPage, residentHistoryRows: 0 }
  }
}
