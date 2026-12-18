/** User-managed metadata is independent of the scheduling algorithm.
 * Missing fields on legacy cards mean unflagged, active, never reset. */
export interface CardMetadata {
  flagged?: boolean
  suspended?: boolean
  lastResetAt?: number
}

export function validateCardMetadata(card: CardMetadata): void {
  if ((card.flagged !== undefined && typeof card.flagged !== 'boolean') ||
      (card.suspended !== undefined && typeof card.suspended !== 'boolean') ||
      (card.lastResetAt !== undefined && (!Number.isSafeInteger(card.lastResetAt) || card.lastResetAt < 0))) {
    throw new Error('Invalid flashcard metadata')
  }
}

export function isCardFlagged(card: CardMetadata): boolean {
  return card.flagged === true
}

export function isCardSuspended(card: CardMetadata): boolean {
  return card.suspended === true
}

export function setCardFlag<C extends CardMetadata>(card: C, flagged: boolean): C {
  validateCardMetadata(card)
  if (typeof flagged !== 'boolean') throw new Error('Invalid flag value')
  return isCardFlagged(card) === flagged ? card : { ...card, flagged }
}

export function setCardSuspension<C extends CardMetadata>(card: C, suspended: boolean): C {
  validateCardMetadata(card)
  if (typeof suspended !== 'boolean') throw new Error('Invalid suspension value')
  return isCardSuspended(card) === suspended ? card : { ...card, suspended }
}

/** Replace exactly one card without mutating the source or unrelated cards. */
export function updateStudyCard<C extends { id: string }, D extends { cards: C[] }>(data: D, cardId: string, update: (card: C) => C): D {
  const matches = data.cards.filter(card => card.id === cardId)
  if (matches.length !== 1) throw new Error('Flashcard is missing or duplicated')
  const before = matches[0]
  const after = update(before)
  if (after.id !== before.id) throw new Error('Flashcard ID cannot change')
  return before === after ? data : { ...data, cards: data.cards.map(card => card === before ? after : card) }
}
