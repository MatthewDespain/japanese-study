import type { KanjiEntry, KanjiInput } from '../types/kanji'

// Unified ideographs plus assigned CJK compatibility ideographs.
// Do not apply Unicode normalization: even NFC can fold some distinct kanji.
const unifiedIdeograph = /^\p{Unified_Ideograph}$/u
const compatibilityIdeograph = /^[\uF900-\uFAFF\u{2F800}-\u{2FA1F}]$/u

export function isKanjiCharacter(character: unknown): character is string {
  return typeof character === 'string' && Array.from(character).length === 1 &&
    (unifiedIdeograph.test(character) ||
      (compatibilityIdeograph.test(character) && /\p{Assigned}/u.test(character)))
}

export function normalizeKanjiCharacter(character: string): string {
  return character.trim()
}

export function findDuplicateKanjiCharacter(
  character: string,
  entries: readonly Pick<KanjiEntry, 'id' | 'character'>[],
  excludeId?: string
): string | undefined {
  const key = normalizeKanjiCharacter(character)
  if (!isKanjiCharacter(key)) return undefined
  return entries.find(entry =>
    entry.id !== excludeId && normalizeKanjiCharacter(entry.character) === key
  )?.id
}

/** Exact target character only; no kana, variants, or internal text folding. */
export function matchesKanjiJapaneseAnswer(
  answer: string,
  input: Pick<KanjiInput, 'character'>
): boolean {
  return isKanjiCharacter(input.character) && normalizeKanjiCharacter(answer) === input.character
}
