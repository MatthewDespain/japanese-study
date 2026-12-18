import { isCardSuspended } from '../../../shared/study/metadata/cardMetadata'
import { getScheduler, DEFAULT_SM2_CONFIG } from '../../../shared/study/scheduling'
import { schedulingMetadata } from '../study/review/vocabularyReview'

import type {
  VocabularyCard,
  CardDirection
} from '../types/vocab'

const DAY = 1440

export function createCard(
  wordId: string,
  direction: CardDirection
): VocabularyCard {
  const state = getScheduler('sm2').initialize(Date.now(), DEFAULT_SM2_CONFIG)
  return {
    id: `${wordId}-${direction}`,
    wordId,
    direction,

    dueAt: state.dueAt,
    interval: state.intervalMinutes,
    repetitions: 0,
    easeFactor: state.easeFactor,
    scheduling: schedulingMetadata(state),

    totalReviews: 0,
    correctReviews: 0,
    incorrectReviews: 0,
    consecutiveCorrect: 0,

    lastReviewedAt: null,
    lastRating: null,

    history: []
  }
}

export function getDueCards(
  cards: VocabularyCard[],
  now = Date.now()
): VocabularyCard[] {
  return cards
    .filter(card => !isCardSuspended(card) && card.dueAt <= now)
    .sort((a, b) => a.dueAt - b.dueAt)
}

export function getAccuracy(
  card: VocabularyCard
): number {
  if (card.totalReviews === 0) {
    return 0
  }

  return (
    card.correctReviews /
    card.totalReviews
  ) * 100
}

export function getDifficultCards(
  cards: VocabularyCard[]
): VocabularyCard[] {
  return cards
    .filter(card =>
      card.totalReviews > 0 &&
      (
        card.lastRating === 'again' ||
        card.lastRating === 'hard' ||
        getAccuracy(card) < 80
      )
    )
    .sort((a, b) => {
      const accuracyDifference =
        getAccuracy(a) - getAccuracy(b)

      return accuracyDifference ||
        b.incorrectReviews - a.incorrectReviews
    })
}

export function formatInterval(
  minutes: number
): string {
  if (minutes < 60) {
    return `${minutes} min`
  }

  if (minutes < DAY) {
    const hours = Math.round(minutes / 60)
    return `${hours} hr`
  }

  const days = Math.round(minutes / DAY)

  return days === 1
    ? '1 day'
    : `${days} days`
}
