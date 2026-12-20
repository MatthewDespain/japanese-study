import { createVocabularyJapaneseComparator } from '../library/utils/vocabularySort'
import { vocabularyCoreBenchmark, coreOperations } from './vocabularyBenchmarkCore'
import { createVocabularySearchIndex, filterVocabularyWords } from '../library/utils/filterVocabularyWords'
import { decodeVocabulary } from '../storage/vocabStorage'
import { getVocabularyColumns } from '../library/components/vocabularyColumns'
import { buildVocabularyFolderDisplay } from '../folders/utils/vocabularyFolderDisplay'
import { sortLibraryEntries } from '../../../shared/library/view'
import { validateImport } from '../import/utils/vocabImport'
import { vocabularyAcceptedAnswers } from '../study/adapters/vocabularyTypedAnswer'
import type { BenchmarkAdapter } from '../../../shared/benchmarks/fixtureRandom'
import type { ParsedImportDocument } from '../../../shared/import/types'
import type { VocabularyFixture } from './vocabularyFixture'

/** Full adapter uses the exact production search, comparator, importer and decoder. */
export const vocabularyBenchmark: BenchmarkAdapter<VocabularyFixture> = {
  ...vocabularyCoreBenchmark,
  summarize(fixture) {
    const index = createVocabularySearchIndex()
    const searchTextCodeUnits = fixture.data.words.reduce((total, word) => total + index(word).length, 0)
    return { ...vocabularyCoreBenchmark.summarize(fixture), searchTextCodeUnits, searchTextUtf16BytesEstimate: searchTextCodeUnits * 2 }
  },
  operations(fixture) {
    const { data, nodes, folderData } = fixture
    const words = data.words
    const searchIndex = createVocabularySearchIndex()
    // Warm benchmark operations share the same index, as successive UI searches do.
    for (const word of words) searchIndex(word)
    const selected = new Set(words.map(word => word.id))
    const raw = JSON.stringify(data)
    const columns = getVocabularyColumns(buildVocabularyFolderDisplay(words, nodes, folderData.memberships))
    const document: ParsedImportDocument = { delimiter: '\t', hasHeader: true, headers: ['Japanese', 'Furigana', 'Meaning', 'Part of speech'], columnCount: 4,
      rows: Array.from({ length: 1000 }, (_, i) => ({ rowNumber: i + 2, cells: [`テスト${i}`, '', `synthetic imported item ${i}`, 'Noun'] })) }
    return [...coreOperations(fixture),
      { name: 'search Japanese', group: 'library', run: () => filterVocabularyWords(words, '地理', [], selected, searchIndex) },
      { name: 'search romaji', group: 'library', run: () => filterVocabularyWords(words, 'chiri', [], selected, searchIndex) },
      { name: 'search English', group: 'library', run: () => filterVocabularyWords(words, 'geography', [], selected, searchIndex) },
      { name: 'search combined POS and flags', group: 'library', run: () => { const flagged = new Set(data.cards.filter(card => card.flagged).map(card => card.wordId)); return filterVocabularyWords(words, 'geography', ['Noun'], selected, searchIndex).filter(word => flagged.has(word.id)) } },
      { name: 'search index cold build', group: 'library', run: () => {
        const index = createVocabularySearchIndex()
        for (const word of words) index(word)
        return index
      } },
      { name: 'search after single entry replacement', group: 'library', run: () => {
        const edited = { ...words[0], meaning: 'benchmark edited meaning' }
        return filterVocabularyWords([edited, ...words.slice(1)], 'benchmark edited', [], selected, searchIndex)
      } },
      { name: 'search Japanese cold (build and query)', group: 'library', run: () => filterVocabularyWords(words, '地理', [], selected, createVocabularySearchIndex()) },
      { name: 'sort Japanese (production comparator)', group: 'library', run: () => sortLibraryEntries(words, 'asc', columns.find(c => c.id === 'japanese')!.compare!) },
      { name: 'sort Japanese cold (including reading keys)', group: 'library', run: () => sortLibraryEntries(words, 'asc', createVocabularyJapaneseComparator()) },
      { name: 'sort folders (production comparator)', group: 'library', run: () => sortLibraryEntries(words, 'asc', columns.find(c => c.id === 'folders')!.compare!) },
      { name: 'import validation (1000 rows)', group: 'library', run: () => validateImport(document, { japanese: 0, furigana: 1, meaning: 2, partOfSpeech: 3 }, words) },
      { name: 'typed accepted answers (Vocabulary adapter)', group: 'study', run: () => vocabularyAcceptedAnswers(words[0]) },
      { name: 'Vocabulary production decode', group: 'storage', run: () => decodeVocabulary(raw) },
    ]
  },
}
