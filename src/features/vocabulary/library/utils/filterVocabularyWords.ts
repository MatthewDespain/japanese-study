import { createSearchIndex } from '../../../../shared/library/searchIndex'
import { filterLibraryEntries } from '../../../../shared/library/view'
import { getPlainReading, getRomaji, normalizeSearch } from '../../../../shared/japanese/furigana'
import { parsePartsOfSpeech } from '../../data/partsOfSpeech'
import type { PartOfSpeech } from '../../data/partsOfSpeech'
import type { VocabularyWord } from '../../types/vocab'

/** Only textual search fields participate; metadata remains a live filter. */
export function createVocabularySearchIndex() {
  return createSearchIndex<VocabularyWord>(
    word => [word.japanese, word.furigana, word.meaning],
    ([japanese, furigana, meaning]) => {
      const reading = furigana.trim() || japanese
      return normalizeSearch([japanese, getPlainReading(reading), getRomaji(reading), meaning].join(' '))
    }
  )
}

const searchIndex = createVocabularySearchIndex()

export function filterVocabularyWords(
  words: readonly VocabularyWord[],
  search: string,
  partFilter: readonly PartOfSpeech[],
  selectedWordIds: ReadonlySet<string>,
  getSearchText = searchIndex
): VocabularyWord[] {
  return filterLibraryEntries(words, normalizeSearch(search), (word, query) => getSearchText(word).includes(query), word => selectedWordIds.has(word.id) && (
    partFilter.length === 0 || parsePartsOfSpeech(word.partOfSpeech).some(part => partFilter.includes(part))
  ))
}
