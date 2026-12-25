import type { FuriganaSegment } from './furigana'

const kanji = /^[\p{Script=Han}々〆]$/u
const kana = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u
const isKanaCharacter = (value: string) => kana.test(value) || value === '\u3099' || value === '\u309a'

/**
 * Inline annotations follow a contiguous kanji run:
 * 余[よ]韻[いん], 余韻[よ][いん], 今日[きょう].
 * One reading covers the whole run; multiple readings must match its length.
 * Unannotated characters and malformed/literal brackets are never discarded.
 * Escaped brackets are literal. Markdown links are left intact; use this
 * parser on text nodes of a future Markdown renderer, not the full document.
 */
export function parseInlineFurigana(value: string): FuriganaSegment[] {
  const chars = Array.from(value)
  const segments: FuriganaSegment[] = []
  let plain = ''
  const flush = () => {
    if (plain) { segments.push({ text: plain }); plain = '' }
  }
  for (let i = 0; i < chars.length;) {
    if (chars[i] === '\\' && (chars[i + 1] === '[' || chars[i + 1] === ']')) {
      plain += chars[i + 1]
      i += 2
      continue
    }
    if (!kanji.test(chars[i])) { plain += chars[i++]; continue }
    const start = i
    while (i < chars.length && kanji.test(chars[i])) i++
    const base = chars.slice(start, i)
    const readings: string[] = []
    let end = i
    while (chars[end] === '[') {
      let close = end + 1
      while (close < chars.length && isKanaCharacter(chars[close].normalize('NFKC'))) close++
      if (close === end + 1 || chars[close] !== ']' || chars[close + 1] === '(') break
      const reading = chars.slice(end + 1, close).join('')
      if (!kana.test(reading.normalize('NFKC'))) break
      readings.push(reading)
      end = close + 1
    }
    if (!readings.length) { plain += base.join(''); continue }
    if (readings.length !== 1 && readings.length !== base.length) {
      plain += chars.slice(start, end).join('')
      i = end
      continue
    }
    flush()
    if (readings.length === 1) segments.push({ text: base.join(''), reading: readings[0] })
    else base.forEach((text, index) => segments.push({ text, reading: readings[index] }))
    i = end
  }
  flush()
  return segments
}

/** Text projections for comparison/search; never guess unannotated readings. */
export function getInlineFuriganaPlainText(value: string): string {
  return parseInlineFurigana(value).map(segment => segment.text).join('')
}

export function getInlineFuriganaReading(value: string): string {
  return parseInlineFurigana(value).map(segment => segment.reading ?? segment.text).join('')
}
