import { filterLibraryEntries } from '../../../../shared/library/view'
import { getPlainReading, getRomaji, normalizeSearch } from '../../../../shared/japanese/furigana'
import { parsePartsOfSpeech } from '../../data/partsOfSpeech'
import type { PartOfSpeech } from '../../data/partsOfSpeech'
import type { VocabularyWord } from '../../types/vocab'

export function filterVocabularyWords(
  words: readonly VocabularyWord[],
  search: string,
  partFilter: readonly PartOfSpeech[],
  selectedWordIds: ReadonlySet<string>
): VocabularyWord[] {
  return filterLibraryEntries(words, normalizeSearch(search), (word, query) => {
    const reading = word.furigana.trim() || word.japanese
    const text = [word.japanese, getPlainReading(reading), getRomaji(reading), word.meaning].join(' ')
    return normalizeSearch(text).includes(query)
  }, word => selectedWordIds.has(word.id) && (
    partFilter.length === 0 || parsePartsOfSpeech(word.partOfSpeech).some(part => partFilter.includes(part))
  ))
}
