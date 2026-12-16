
import { toHiragana, toRomaji } from 'wanakana'

export interface FuriganaSegment {
  text: string
  reading?: string
}

const KANJI = /^[\p{Script=Han}々〆]$/u

const KANA =
  /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u

export function getPlainReading(
  furigana: string
): string {
  return furigana.replace(/[[\]]/g, '')
}

export function getRomaji(
  furigana: string
): string {
  return toRomaji(
    getPlainReading(furigana)
  ).toLowerCase()
}

export function parseFurigana(
  japanese: string,
  furigana: string
): FuriganaSegment[] | null {
  const characters = Array.from(japanese.trim())

  const reading = furigana.trim()

  const segments: FuriganaSegment[] = []

  let japaneseIndex = 0
  let readingIndex = 0

  while (readingIndex < reading.length) {
    const character = reading[readingIndex]

    // Bracketed furigana.
    if (character === '[') {
      const annotations: string[] = []
      while (reading[readingIndex] === '[') {
        const closingIndex = reading.indexOf(']', readingIndex + 1)
        if (closingIndex === -1) return null
        const annotation = reading.slice(readingIndex + 1, closingIndex)
        if (!KANA.test(annotation)) return null
        annotations.push(annotation)
        readingIndex = closingIndex + 1
      }

      const kanji: string[] = []
      while (japaneseIndex < characters.length && KANJI.test(characters[japaneseIndex])) {
        kanji.push(characters[japaneseIndex++])
      }
      if (!kanji.length) return null
      // One annotation covers the entire contiguous kanji group; otherwise
      // require one annotation per character instead of guessing alignment.
      if (annotations.length === 1) {
        segments.push({ text: kanji.join(''), reading: annotations[0] })
      } else if (annotations.length === kanji.length) {
        kanji.forEach((text, index) => segments.push({ text, reading: annotations[index] }))
      } else {
        return null
      }

      continue
    }

    // Unmatched closing bracket.
    if (character === ']') {
      return null
    }

    const japaneseCharacter =
      characters[japaneseIndex]

    if (!japaneseCharacter) {
      return null
    }

    // Unbracketed characters must match the
    // original spelling.
    if (
      toHiragana(character) !==
      toHiragana(japaneseCharacter)
    ) {
      return null
    }

    // Kanji must have bracketed annotations.
    if (KANJI.test(japaneseCharacter)) {
      return null
    }

    segments.push({
      text: japaneseCharacter
    })

    japaneseIndex++
    readingIndex++
  }

  if (japaneseIndex !== characters.length) {
    return null
  }

  return segments
}

export function normalizeSearch(
  value: string
): string {
  return toHiragana(
    value.normalize('NFKC').trim().toLowerCase(),
    { passRomaji: true }
  )
}
