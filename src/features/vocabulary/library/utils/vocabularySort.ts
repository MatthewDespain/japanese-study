import { createLocaleComparator, createSortKey } from '../../../../shared/library/sortKeys'
import { getPlainReading } from '../../../../shared/japanese/plainReading'
import type { VocabularyWord } from '../../types/vocab'

const compareReading = createLocaleComparator('ja', { numeric: true, sensitivity: 'base' })
const compareSpelling = createLocaleComparator('ja', { numeric: true })
const compareMeaning = createLocaleComparator('en', { numeric: true, sensitivity: 'base' })

export function createVocabularyJapaneseComparator() {
  const key = createSortKey((word: VocabularyWord) => word.furigana.trim() || word.japanese, getPlainReading)
  return (first: VocabularyWord, second: VocabularyWord) =>
    compareReading(key(first), key(second)) || compareSpelling(first.japanese, second.japanese)
}

export const compareVocabularyJapanese = createVocabularyJapaneseComparator()
export const compareVocabularyMeaning = (first: VocabularyWord, second: VocabularyWord) => compareMeaning(first.meaning, second.meaning)
