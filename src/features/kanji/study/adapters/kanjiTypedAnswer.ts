import type { TypedAnswerMatcher } from '../../../../shared/study/engine/typedAnswer'
import { isKanjiCharacter, matchesKanjiJapaneseAnswer } from '../../domain/kanjiIdentity'
import type { KanjiEntry } from '../../types/kanji'

/** Only the exact stored ideograph is a valid answer. Readings, meanings, and
 * Unicode-normalized variants are deliberately not additional accepted answers. */
export function kanjiAcceptedAnswers(entry: Pick<KanjiEntry, 'character'>): string[] {
  return isKanjiCharacter(entry.character) ? [entry.character] : []
}

/** Reuse the domain identity policy rather than the default NFKC matcher. */
export const matchesKanjiTypedAnswer: TypedAnswerMatcher = (value, accepted) =>
  accepted.some(character => matchesKanjiJapaneseAnswer(value, { character }))
