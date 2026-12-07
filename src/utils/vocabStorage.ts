
import type { VocabularyData } from '../types/vocab'

const STORAGE_KEY = 'japanese-study-vocab-v1'

export function createEmptyVocabulary(): VocabularyData {
  return {
    version: 1,
    words: [],
    cards: []
  }
}

export function loadVocabulary(): VocabularyData {
  const saved = localStorage.getItem(STORAGE_KEY)

  if (!saved) {
    return createEmptyVocabulary()
  }

  const parsed = JSON.parse(saved) as VocabularyData

  if (
    parsed.version !== 1 ||
    !Array.isArray(parsed.words) ||
    !Array.isArray(parsed.cards)
  ) {
    throw new Error(
      'Invalid or unsupported vocabulary data.'
    )
  }

  return parsed
}

export function saveVocabulary(
  data: VocabularyData
): void {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(data)
  )
}
