import { useState } from 'react'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { useLibraryPagination } from '../../../../shared/library/useLibraryPagination'
import { useRowSelection } from '../../../../shared/library/useRowSelection'
import { sortLibraryEntries } from '../../../../shared/library/view'
import type { LibrarySort } from '../../../../shared/library/view'
import type { PartOfSpeech } from '../../data/partsOfSpeech'
import type { useFolders } from '../../folders/hooks/useFolders'
import { buildVocabularyFolderDisplay } from '../../folders/utils/vocabularyFolderDisplay'
import { summarizeCardSort, compareOptionalNumber } from '../../../../shared/study/metadata/cardSortSummary'
import type { VocabularyCard, VocabularyWord } from '../../types/vocab'
import { getVocabularyColumns } from '../components/vocabularyColumns'
import type { VocabularySortField } from '../components/vocabularyColumns'
import { filterVocabularyWords } from '../utils/filterVocabularyWords'

type ViewFolders = Pick<ReturnType<typeof useFolders>, 'nodes' | 'memberships' | 'getSelectedFolderWords'>

export function useVocabularyLibraryView(words: VocabularyWord[], cards: VocabularyCard[], folders: ViewFolders) {
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [partFilter, setPartFilter] = useState<PartOfSpeech[]>([])
  const [sort, setSort] = useState<LibrarySort<VocabularySortField>>({ field: 'createdAt', direction: 'desc' })
  const folderSelection = useFolderSelection(folders.nodes)
  const selectedWords = folders.getSelectedFolderWords(folderSelection.selectedIds, words)
  const selectedWordIds = new Set(selectedWords.map(word => word.id))
  const summaries = summarizeCardSort(cards, card => card.wordId, card => card.dueAt, card => card.interval)
  const filteredWords = filterVocabularyWords(words, search, partFilter, selectedWordIds)
    .filter(word => !flaggedOnly || summaries.get(word.id)?.flagged)
  const columns = getVocabularyColumns(buildVocabularyFolderDisplay(words, folders.nodes, folders.memberships))
  const compare = columns.find(column => column.id === sort.field)?.compare ??
    ((first, second) => first.createdAt - second.createdAt)
  const sortedWords = sort.field === 'nextReview' || sort.field === 'interval'
    ? [...filteredWords].sort((a, b) => compareOptionalNumber(
      sort.field === 'nextReview' ? summaries.get(a.id)?.nextReview : summaries.get(a.id)?.interval,
      sort.field === 'nextReview' ? summaries.get(b.id)?.nextReview : summaries.get(b.id)?.interval,
      sort.direction))
    : sortLibraryEntries(filteredWords, sort.direction, sort.field === 'flagged'
      ? (a, b) => Number(Boolean(summaries.get(b.id)?.flagged)) - Number(Boolean(summaries.get(a.id)?.flagged))
      : compare)
  const pagination = useLibraryPagination(sortedWords)
  const selection = useRowSelection({
    allIds: words.map(word => word.id),
    visibleIds: pagination.pageEntries.map(word => word.id)
  })

  function resetPage() {
    pagination.setPage(1)
  }

  return {
    search, partFilter, sort, flaggedOnly, columns, pagination, selection, folderSelection,
    totalCount: words.length,
    matchingCount: sortedWords.length,
    hasFilters: Boolean(flaggedOnly || search || partFilter.length || !folderSelection.isAllSelected),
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
      setFlaggedOnly(false)
      setSearch('')
      setPartFilter([])
      folderSelection.selectAll()
    },
    changeSort(field: VocabularySortField) {
      resetPage()
      setSort({ field, direction: field === 'createdAt' ? 'desc' : 'asc' })
    },
    reverseSort() {
      resetPage()
      setSort(previous => ({ ...previous, direction: previous.direction === 'asc' ? 'desc' : 'asc' }))
    },
    changeFlaggedOnly(value: boolean) {
      resetPage()
      setFlaggedOnly(value)
    }
  }
}
