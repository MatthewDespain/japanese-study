import { memoizeStudyCalculation } from '../../../../shared/study/engine/memoizedCalculation'
import { createTimeBoundaryCache } from '../../../../shared/study/engine/timeBoundaryCache'
import { localReviewDay } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import { buildVocabularyFolderDisplay } from '../../folders/utils/vocabularyFolderDisplay'
import { getVocabularyStudyPool } from './vocabularyStudyPool'
import { countEligibleVocabularyFolders } from './vocabularyReviewCounts'
import { getVocabularyReviewPool, getVocabularyReviewForecastSnapshot } from './vocabularyReviewPool'
import type { ReviewSelection } from './vocabularyReviewPool'
import type { VocabularyCard, VocabularyData, VocabularyWord } from '../../types/vocab'
import { getVocabularyEligibilitySnapshot } from '../review/vocabularyEligibilitySnapshot'
import type { VocabularyEligibilitySnapshot } from '../review/vocabularyEligibilitySnapshot'

type Scope = Omit<ReviewSelection, 'now'>
export type ReviewStudyInput = Scope & { data: VocabularyData }

export function createVocabularyStudyMemo() {
  const practice = memoizeStudyCalculation((words: VocabularyWord[], cards: readonly VocabularyCard[], scope: Scope) => {
    const cardsInScope = getVocabularyStudyPool({ ...scope, words, cards, mode: 'practice', now: 0 }).cards
    const order = new Map(words.map((word, i) => [word.id, i]))
    return { cards: cardsInScope, orderedIds: [...cardsInScope].sort((a,b) => (order.get(a.wordId) ?? 0) - (order.get(b.wordId) ?? 0)).map(card => card.id), byId: new Map(cardsInScope.map(card => [card.id, card])), selectedWordIds: new Set(cardsInScope.map(card => card.wordId)) }
  })
  const pool = memoizeStudyCalculation((input: ReviewStudyInput, snapshot: VocabularyEligibilitySnapshot) => {
    const result = getVocabularyReviewPool(input.data, { ...input, now: snapshot.asOf }, () => snapshot.cards)
    if (result.error) throw new Error(result.error)
    return { ...result, ids: result.cards.map(card => card.id), byId: new Map(result.cards.map(card => [card.id, card])) }
  })
  const counts = memoizeStudyCalculation(countEligibleVocabularyFolders)
  const forecast = createTimeBoundaryCache((input: ReviewStudyInput, now) => getVocabularyReviewForecastSnapshot(input.data, { ...input, now }),
    now => `${localReviewDay(now)}|${Intl.DateTimeFormat().resolvedOptions().timeZone}|${new Date(now).getTimezoneOffset()}`)
  return { practice, pool, counts, forecast, display: memoizeStudyCalculation(buildVocabularyFolderDisplay),
    eligible: getVocabularyEligibilitySnapshot }
}
