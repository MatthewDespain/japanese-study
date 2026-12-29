import { getPlainReading, parseFurigana } from '../../../../shared/japanese/furigana'
import { parseInlineFurigana } from '../../../../shared/japanese/inlineFurigana'

export interface VocabularyJapaneseFields { japanese: string; furigana: string }

/** Re-express existing stored readings in the inline editor without migration.
 * An unalignable legacy reading is shown as a fallback annotation; the exact
 * original fields are retained if the user leaves that text unchanged. */
export function formatVocabularyJapaneseInput({ japanese, furigana }: VocabularyJapaneseFields): string {
  if (!furigana.trim()) return japanese
  const segments = parseFurigana(japanese, furigana) ?? parseFurigana(japanese, '[' + furigana + ']')
  if (segments) return segments.map(s => s.text + (s.reading ? '[' + s.reading + ']' : '')).join('')
  return japanese + '[' + getPlainReading(furigana) + ']'
}

/** Translate inline ruby into the existing separate spelling/reading schema.
 * Reject malformed/misaligned annotations instead of storing brackets in the word. */
export function parseVocabularyJapaneseInput(value: string, existing?: VocabularyJapaneseFields): VocabularyJapaneseFields | null {
  if (existing && value === formatVocabularyJapaneseInput(existing)) {
    return { japanese: existing.japanese, furigana: existing.furigana }
  }
  const text = value.trim()
  const segments = parseInlineFurigana(text)
  if (segments.some(s => /[[\]]/.test(s.text))) return null
  const japanese = segments.map(s => s.text).join('')
  if (!segments.some(s => s.reading)) return { japanese, furigana: '' }
  const furigana = segments.map(s => s.reading ? '[' + s.reading.normalize('NFKC') + ']' : s.text).join('')
  return parseFurigana(japanese, furigana) ? { japanese, furigana } : null
}
