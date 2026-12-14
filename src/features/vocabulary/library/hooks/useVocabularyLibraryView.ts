import { useState } from 'react'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { useLibraryPagination } from '../../../../shared/library/useLibraryPagination'
import { useRowSelection } from '../../../../shared/library/useRowSelection'
import { nextLibrarySort, sortLibraryEntries } from '../../../../shared/library/view'
import type { LibrarySort } from '../../../../shared/library/view'
import type { PartOfSpeech } from '../../data/partsOfSpeech'
import type { useFolders } from '../../folders/hooks/useFolders'
import { buildVocabularyFolderDisplay } from '../../folders/utils/vocabularyFolderDisplay'
import type { VocabularyWord } from '../../types/vocab'
import { getVocabularyColumns } from '../components/vocabularyColumns'
import type { VocabularySortField } from '../components/vocabularyColumns'
import { filterVocabularyWords } from '../utils/filterVocabularyWords'

type ViewFolders = Pick<ReturnType<typeof useFolders>, 'nodes' | 'memberships' | 'getSelectedFolderWords'>

export function useVocabularyLibraryView(words: VocabularyWord[], folders: ViewFolders) {
  const [search, setSearch] = useState('')
  const [partFilter, setPartFilter] = useState<PartOfSpeech[]>([])
  const [sort, setSort] = useState<LibrarySort<VocabularySortField>>({ field: 'createdAt', direction: 'desc' })
  const folderSelection = useFolderSelection(folders.nodes)
  const selectedWords = folders.getSelectedFolderWords(folderSelection.selectedIds, words)
  const selectedWordIds = new Set(selectedWords.map(word => word.id))
  const filteredWords = filterVocabularyWords(words, search, partFilter, selectedWordIds)
  const columns = getVocabularyColumns(buildVocabularyFolderDisplay(words, folders.nodes, folders.memberships))
  const compare = columns.find(column => column.id === sort.field)?.compare ??
    ((first, second) => first.createdAt - second.createdAt)
  const sortedWords = sortLibraryEntries(filteredWords, sort.direction, compare)
  const pagination = useLibraryPagination(sortedWords)
  const selection = useRowSelection({
    allIds: words.map(word => word.id),
    visibleIds: pagination.pageEntries.map(word => word.id)
  })

  function resetPage() {
    pagination.setPage(1)
  }

  return {
    search, partFilter, sort, columns, pagination, selection, folderSelection,
    totalCount: words.length,
    matchingCount: sortedWords.length,
    hasFilters: Boolean(search || partFilter.length || !folderSelection.isAllSelected),
    resetPage,
    changeSearch(value: string) {
      setSearch(value)
      resetPage()
    },
    changePartFilter(parts: PartOfSpeech[]) {
      setPartFilter(parts)
      resetPage()
    },
    clearFilters() {
      resetPage()
      setSearch('')
      setPartFilter([])
      folderSelection.selectAll()
    },
    changeSort(field: VocabularySortField) {
      resetPage()
      setSort(previous => nextLibrarySort(previous, field))
    }
  }
}
