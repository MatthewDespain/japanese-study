import type { RepositoryMutation, ReviewHistoryRecord } from '../../../../shared/storage/repository/contracts'
import type { DailyStudyLimits } from '../../../../shared/study/scheduling'
import { validateDailyLimits } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import { applyVocabularyReview, undoVocabularyReview, vocabularyHistoryCount } from '../../study/review/vocabularyReview'
import type { VocabularyReviewPreview, ReviewUndo } from '../../study/review/vocabularyReview'
import { applyVocabularyCardAction } from '../../study/review/vocabularyCardMetadata'
import type { VocabularyCardAction } from '../../study/review/vocabularyCardMetadata'
import type { CardRating, VocabularyCard, VocabularyData } from '../../types/vocab'
import { projectVocabularyCard } from '../migration/vocabularyMigration'
import type { VocabularyRepositoryRecords } from '../migration/vocabularyMigration'
import type { VocabularyRecordCache } from './vocabularyRecordCache'

type Mutation = RepositoryMutation<VocabularyRepositoryRecords>
export interface ReviewCommand<T> {
  data: VocabularyData
  result: T
  mutations: Mutation[]
}

function cardMutation(cache: VocabularyRecordCache, card: VocabularyCard): Mutation[] {
  const existing = cache.get('cards', card.id)
  if (!existing || existing.entryId !== card.wordId) throw new Error('Missing committed flashcard record.')
  return cache.upsert('cards', projectVocabularyCard(card, existing.position))
}
function dayMutations(cache: VocabularyRecordCache, data: VocabularyData, day: string): Mutation[] {
  const usage = data.reviewDays?.[day]
  const settings = cache.get('settings', 'study')
  if (!usage || !settings) throw new Error('Missing daily usage or committed settings.')
  return [
    ...cache.upsert('dailyUsage', { id: day, ...usage }),
    ...cache.upsert('settings', { ...settings, reviewDaysPresent: true })
  ]
}

/** Domain functions remain the sole scheduler authority. Repository planners
 * encode only the affected card, event and counters, not the full snapshot. */
export function planScheduledReview(cache: VocabularyRecordCache, data: VocabularyData, preview: VocabularyReviewPreview, rating: CardRating, now: number, id: string, hasReviewId = (key: string) => cache.has('reviewHistory', key)): ReviewCommand<ReviewUndo> {
  const result = applyVocabularyReview(data, preview, rating, now, id, hasReviewId)
  const { before, after, day } = result.undo
  const sequence = vocabularyHistoryCount(before)
  const event = result.undo.event ?? after.history[sequence]
  if (!event || event.id !== id || vocabularyHistoryCount(after) !== sequence + 1) throw new Error('Invalid review event append.')
  return {
    data: result.data, result: result.undo,
    mutations: [
      ...cardMutation(cache, after),
      { store: 'reviewHistory', kind: 'insert', record: { ...event, cardId: after.id, sequence } },
      ...dayMutations(cache, result.data, day)
    ]
  }
}

export function planReviewUndo(cache: VocabularyRecordCache, data: VocabularyData, undo: ReviewUndo, verifiedEvent?: ReviewHistoryRecord): ReviewCommand<boolean> {
  const next = undoVocabularyReview(data, undo)
  const sequence = vocabularyHistoryCount(undo.before)
  const event = undo.event ?? undo.after.history[sequence]
  const persisted = event && (verifiedEvent ?? cache.get('reviewHistory', event.id))
  if (!persisted || persisted.id !== event.id || persisted.cardId !== undo.after.id || persisted.sequence !== sequence || vocabularyHistoryCount(undo.after) !== sequence + 1) throw new Error('Missing committed review event.')
  return { data: next, result: true, mutations: [
    ...cardMutation(cache, undo.before),
    { store: 'reviewHistory', kind: 'delete', id: persisted.id },
    ...dayMutations(cache, next, undo.day)
  ] }
}

export function planCardMetadata(cache: VocabularyRecordCache, data: VocabularyData, id: string, action: VocabularyCardAction): ReviewCommand<boolean> {
  const next = applyVocabularyCardAction(data, id, action)
  const card = next.cards.find(c => c.id === id)
  if (!card) throw new Error('Missing flashcard.')
  return { data: next, result: true, mutations: cardMutation(cache, card) }
}

export function planDailyLimits(cache: VocabularyRecordCache, data: VocabularyData, limits: DailyStudyLimits): ReviewCommand<boolean> {
  validateDailyLimits(limits)
  const settings = cache.get('settings', 'study')
  if (!settings) throw new Error('Missing committed study settings.')
  return { data: { ...data, dailyLimits: { ...limits } }, result: true,
    mutations: cache.upsert('settings', { ...settings, dailyLimits: { ...limits } }) }
}
