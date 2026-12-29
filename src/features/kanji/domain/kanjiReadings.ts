export type KanjiReadingKind = 'onyomi' | 'kunyomi'

// A deliberately limited kana alphabet, including combining voicing marks,
// iteration marks, halfwidth kana and the prolonged sound mark. No romaji,
// kanji, punctuation, okurigana separators or furigana brackets.
const kanaInput = /^(?:[ぁ-ゖァ-ヺゝゞヽヾー\uFF66-\uFF9F]|\u3099|\u309A)+$/u
const katakanaReading = /^[ァ-ヺ][ァ-ヺヽヾー]*$/u
const hiraganaReading = /^(?:[わゐゑを]\u3099|[ぁ-ゖ])(?:[わゐゑを]\u3099|[ぁ-ゖゝゞー])*$/u

/** Convert kana script by code point, not transliteration. Preserve ー and
 * iteration marks; decompose first so voiced marks survive rare kana variants. */
export function normalizeKanjiReading(raw: string, kind: KanjiReadingKind): string | null {
  const text = raw.trim()
  if (!kanaInput.test(text)) return null
  const normalized = text.normalize('NFKC').normalize('NFD')
  const converted = Array.from(normalized, char => {
    const code = char.codePointAt(0)!
    if (kind === 'onyomi' && ((code >= 0x3041 && code <= 0x3096) || code === 0x309d || code === 0x309e))
      return String.fromCodePoint(code + 0x60)
    if (kind === 'kunyomi' && ((code >= 0x30a1 && code <= 0x30f6) || code === 0x30fd || code === 0x30fe))
      return String.fromCodePoint(code - 0x60)
    return char
  }).join('').normalize('NFC')
  return (kind === 'onyomi' ? katakanaReading : hiraganaReading).test(converted)
    ? converted : null
}

/** Each user text field accepts comma-, slash- or newline-separated readings.
 * Do not split on dots or hyphens: these may denote forbidden okurigana. */
export function splitKanjiReadingText(text: string): string[] {
  return text.split(/[,、，/／\r\n]+/u).map(value => value.trim()).filter(Boolean)
}
