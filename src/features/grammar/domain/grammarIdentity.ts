import { getInlineFuriganaPlainText } from '../../../shared/japanese/inlineFurigana'
import type { GrammarEntry, GrammarInput } from '../types/grammar'

/** Unique name, not semantic equivalence. Preserve meaningful punctuation,
 * qualifiers, internal spaces and kana distinctions. */
export function normalizeGrammarName(name: string): string {
  return getInlineFuriganaPlainText(name).normalize('NFKC').trim().toLowerCase()
}

export function findDuplicateGrammarName(
  name: string,
  entries: readonly Pick<GrammarEntry, 'id' | 'grammar'>[],
  excludeId?: string
): string | undefined {
  const key = normalizeGrammarName(name)
  if (!key) return undefined
  return entries.find(entry => entry.id !== excludeId && normalizeGrammarName(entry.grammar) === key)?.id
}

/** Retain the annotated source for display; normalization is a study policy. */
export function getGrammarJapaneseAnswer(input: Pick<GrammarInput, 'grammar' | 'japaneseAnswer'>): string {
  return input.grammar
}

/** Japanese recall ignores furigana annotations, whitespace and tilde variants.
 * Keep meaningful punctuation and qualifiers; this is not the uniqueness key. */
export function normalizeGrammarRecallAnswer(answer: string): string {
  return normalizeGrammarName(answer).replace(/[\s~〜]/gu, '')
}

export function matchesGrammarJapaneseAnswer(answer: string, input: Pick<GrammarInput, 'grammar'>): boolean {
  const expected = normalizeGrammarRecallAnswer(input.grammar)
  return expected.length > 0 && normalizeGrammarRecallAnswer(answer) === expected
}
