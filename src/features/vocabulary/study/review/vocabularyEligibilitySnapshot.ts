import { createTimeBoundaryCache } from '../../../../shared/study/engine/timeBoundaryCache'
import { localReviewDay } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import type { VocabularyCard, VocabularyData } from '../../types/vocab'
import { eligibleVocabularyReviews } from './vocabularyReview'

export interface VocabularyEligibilitySnapshot {
  readonly cards: readonly VocabularyCard[]
  readonly count: number
  readonly nextAt: number
  readonly asOf: number
}

/** UI-only cache. Persistence and submission continue to use fresh validation.
 * All production writes replace the VocabularyData object rather than mutating it.
 * Use every future due timestamp as a conservative boundary, even for blocked cards.
 */
export function createVocabularyEligibilityReader() {
  return createTimeBoundaryCache((data: VocabularyData, now): { value: VocabularyEligibilitySnapshot; nextAt: number } => {
    const cards = eligibleVocabularyReviews(data, now)
    let nextAt = Infinity
    for (const card of data.cards) {
      if (card.dueAt > now && card.dueAt < nextAt) nextAt = card.dueAt
    }
    return { value: Object.freeze({ cards: Object.freeze(cards), count: new Set(cards.map(card => card.id)).size, nextAt, asOf: now }), nextAt }
  }, now => `${localReviewDay(now)}|${Intl.DateTimeFormat().resolvedOptions().timeZone}|${new Date(now).getTimezoneOffset()}`)
}

export const getVocabularyEligibilitySnapshot = createVocabularyEligibilityReader()
