
import type {
  VocabularyCard,
  CardDirection,
  CardRating,
  ReviewMode
} from '../types/vocab'

const MINUTE = 60 * 1000
const DAY = 1440

export function createCard(
  wordId: string,
  direction: CardDirection
): VocabularyCard {
  return {
    id: `${wordId}-${direction}`,
    wordId,
    direction,

    dueAt: Date.now(),
    interval: 0,
    repetitions: 0,
    easeFactor: 2.5,

    totalReviews: 0,
    correctReviews: 0,
    incorrectReviews: 0,
    consecutiveCorrect: 0,

    lastReviewedAt: null,
    lastRating: null,

    history: []
  }
}

export function calculateInterval(
  card: VocabularyCard,
  rating: CardRating
): number {
  const currentInterval = card.interval

  switch (rating) {
    case 'again':
      return 1

    case 'hard':
      return currentInterval < DAY
        ? 10
        : Math.ceil(currentInterval * 1.2)

    case 'good':
      if (currentInterval < DAY) {
        return DAY
      }

      return Math.ceil(
        currentInterval * card.easeFactor
      )

    case 'easy':
      if (currentInterval < DAY) {
        return 4 * DAY
      }

      return Math.ceil(
        currentInterval * card.easeFactor * 1.3
      )
  }
}

export function rateCard(
  card: VocabularyCard,
  rating: CardRating,
  mode: ReviewMode = 'scheduled'
): VocabularyCard {
  const now = Date.now()
  const correct = rating !== 'again'

  const updated: VocabularyCard = {
    ...card,

    totalReviews: card.totalReviews + 1,

    correctReviews:
      card.correctReviews + (correct ? 1 : 0),

    incorrectReviews:
      card.incorrectReviews + (correct ? 0 : 1),

    consecutiveCorrect: correct
      ? card.consecutiveCorrect + 1
      : 0,

    lastReviewedAt: now,
    lastRating: rating
  }

  // Only scheduled reviews change the schedule.
  if (mode === 'scheduled') {
    const interval = calculateInterval(card, rating)

    updated.interval = interval
    updated.dueAt = now + interval * MINUTE

    updated.repetitions = correct
      ? card.repetitions + 1
      : 0

    switch (rating) {
      case 'again':
        updated.easeFactor = Math.max(
          1.3,
          card.easeFactor - 0.2
        )
        break

      case 'hard':
        updated.easeFactor = Math.max(
          1.3,
          card.easeFactor - 0.15
        )
        break

      case 'easy':
        updated.easeFactor = Math.min(
          3.5,
          card.easeFactor + 0.15
        )
        break
    }
  }

  updated.history = [
    ...card.history,
    {
      id: crypto.randomUUID(),
      timestamp: now,
      rating,
      mode,
      intervalBefore: card.interval,
      intervalAfter: updated.interval
    }
  ]

  return updated
}

export function getDueCards(
  cards: VocabularyCard[]
): VocabularyCard[] {
  const now = Date.now()

  return cards
    .filter(card => card.dueAt <= now)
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
