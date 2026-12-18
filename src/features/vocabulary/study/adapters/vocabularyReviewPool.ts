import { isCardSuspended, validateCardMetadata } from '../../../../shared/study/metadata/cardMetadata'
import { forecastReviews } from '../../../../shared/study/engine/reviewCompletion'
import { DEFAULT_DAILY_LIMITS } from '../../../../shared/study/scheduling/configuration'
import { dailyReviewUsage, vocabularySchedulingState } from '../review/vocabularyReview'
import type { VocabularyData } from '../../types/vocab'
import { eligibleVocabularyReviews } from '../review/vocabularyReview'
import { getVocabularyStudyPool } from './vocabularyStudyPool'
import { directions, normalizeVocabularyPreferences } from './vocabularyStudyPreferences'

export const REVIEW_PREFERENCES_KEY = 'japanese-study-vocabulary-review-settings-v1'
export function normalizeVocabularyReviewPreferences(raw: unknown) {
  return { ...normalizeVocabularyPreferences(raw), format: 'flashcards' as const, directions, shuffle: true, alwaysShowReading: false }
}

type Selection = Pick<Parameters<typeof getVocabularyStudyPool>[0], 'nodes' | 'memberships' | 'selectedFolderIds' | 'settings' | 'now'>

/** Only due cards with available daily allowance, further filtered by folder and direction. */
export function getVocabularyReviewPool(data: VocabularyData, selection: Selection) {
  const settings = normalizeVocabularyReviewPreferences(selection.settings)
  try {
    const cards = eligibleVocabularyReviews(data, selection.now)
    return { ...getVocabularyStudyPool({ ...selection, words: data.words, cards, settings, mode: 'review' }), error: null }
  } catch (error) {
    return { settings, cards: [], error: error instanceof Error ? error.message : 'Unable to load review cards.' }
  }
}

/** Forecast uses the same folder and direction selection, including not-yet-due cards. */
export function getVocabularyReviewForecast(data: VocabularyData, selection: Selection) {
  const settings = normalizeVocabularyReviewPreferences(selection.settings)
  const { cards } = getVocabularyStudyPool({ ...selection, words: data.words, cards: data.cards, settings, mode: 'practice' })
  return forecastReviews(cards.filter(card => { validateCardMetadata(card); return !isCardSuspended(card) }).map(card => ({ id: card.id, dueAt: card.dueAt, stage: vocabularySchedulingState(card).stage })), selection.now, dailyReviewUsage(data, selection.now), data.dailyLimits ?? DEFAULT_DAILY_LIMITS)
}
