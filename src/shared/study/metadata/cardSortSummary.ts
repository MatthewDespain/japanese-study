import { isCardFlagged, isCardSuspended } from './cardMetadata'
import type { CardMetadata } from './cardMetadata'

export interface CardSortSummary {
  flagged: boolean
  nextReview: number | null
  interval: number | null
}

export function summarizeCardSort<C extends CardMetadata>(cards: readonly C[], entryId: (card: C) => string, due: (card: C) => number, interval: (card: C) => number) {
  const summaries = new Map<string, CardSortSummary>()
  for (const card of cards) {
    const id = entryId(card)
    const summary = summaries.get(id) ?? { flagged: false, nextReview: null, interval: null }
    summary.flagged ||= isCardFlagged(card)
    if (!isCardSuspended(card)) {
      const d = due(card), i = interval(card)
      if (Number.isFinite(d)) summary.nextReview = Math.min(summary.nextReview ?? d, d)
      if (Number.isFinite(i) && i >= 0) summary.interval = Math.min(summary.interval ?? i, i)
    }
    summaries.set(id, summary)
  }
  return summaries
}

/** Missing values remain last regardless of direction. */
export function compareOptionalNumber(a: number | null | undefined, b: number | null | undefined, direction: 'asc' | 'desc') {
  if (a == null) return b == null ? 0 : 1
  if (b == null) return -1
  return (direction === 'asc' ? 1 : -1) * (a - b)
}
