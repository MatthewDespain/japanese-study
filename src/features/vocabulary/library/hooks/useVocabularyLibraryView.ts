import { folderPanePreferences, useFlaggedOnly } from '../../../../shared/folders/folderPanePreferences'
import { useMemo } from 'react'
import { useLibraryPreferences } from '../../../../shared/library/useLibraryPreferences'
import { PARTS_OF_SPEECH, recognizePartOfSpeech } from '../../data/partsOfSpeech'
import type { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { useLibraryPagination } from '../../../../shared/library/useLibraryPagination'
import { useRowSelection } from '../../../../shared/library/useRowSelection'
import { nextLibrarySort, sortLibraryEntries } from '../../../../shared/library/view'
import type { PartOfSpeech } from '../../data/partsOfSpeech'
import type { useFolders } from '../../folders/hooks/useFolders'
import { getSelectedFolderWords } from '../../folders/utils/vocabularyFolderMembership'
import { buildVocabularyFolderDisplay } from '../../folders/utils/vocabularyFolderDisplay'
import { summarizeCardSort, compareOptionalNumber } from '../../../../shared/study/metadata/cardSortSummary'
import type { VocabularyCard, VocabularyWord } from '../../types/vocab'
import { getVocabularyColumns } from '../components/vocabularyColumns'
import type { VocabularySortField } from '../components/vocabularyColumns'
import { filterVocabularyWords } from '../utils/filterVocabularyWords'

type ViewFolders = Pick<ReturnType<typeof useFolders>, 'nodes' | 'memberships'>

export function useVocabularyLibraryView(words: VocabularyWord[], cards: VocabularyCard[], folders: ViewFolders, folderSelection: ReturnType<typeof useFolderSelection>) {
  const {preferences,update,reset,hasPreferences} = useLibraryPreferences<VocabularySortField,PartOfSpeech>(
    'japanese-study-vocabulary-library-preferences-v1',
    ['japanese','meaning','partOfSpeech','folders','createdAt','nextReview','interval','flagged'],
    PARTS_OF_SPEECH,{field:'createdAt',direction:'desc'}, value => typeof value === 'string' ? recognizePartOfSpeech(value) : undefined)
  const {query:search,categories:partFilter,sort} = preferences
  const flaggedOnly = useFlaggedOnly()
  const { nodes, memberships } = folders
  const { selectedIds } = folderSelection
  const selectedWordIds = useMemo(() => new Set(getSelectedFolderWords(selectedIds, nodes, words, memberships).map(word => word.id)), [selectedIds, nodes, words, memberships])
  const summaries = useMemo(() => summarizeCardSort(cards, card => card.wordId, card => card.dueAt, card => card.interval), [cards])
  const filteredWords = useMemo(() => filterVocabularyWords(words, search, partFilter, selectedWordIds)
    .filter(word => !flaggedOnly || summaries.get(word.id)?.flagged), [words, search, partFilter, selectedWordIds, flaggedOnly, summaries])
  const columns = useMemo(() => getVocabularyColumns(buildVocabularyFolderDisplay(words, nodes, memberships)), [words, nodes, memberships])
  const sortedWords = useMemo(() => {
    const compare = columns.find(column => column.id === sort.field)?.compare ??
      ((first, second) => first.createdAt - second.createdAt)
    return sort.field === 'nextReview' || sort.field === 'interval'
      ? [...filteredWords].sort((a, b) => compareOptionalNumber(
        sort.field === 'nextReview' ? summaries.get(a.id)?.nextReview : summaries.get(a.id)?.interval,
        sort.field === 'nextReview' ? summaries.get(b.id)?.nextReview : summaries.get(b.id)?.interval,
        sort.direction))
      : sortLibraryEntries(filteredWords, sort.direction, sort.field === 'flagged'
        ? (a, b) => Number(Boolean(summaries.get(b.id)?.flagged)) - Number(Boolean(summaries.get(a.id)?.flagged))
        : compare)
  }, [columns, filteredWords, sort, summaries])
  const pagination = useLibraryPagination(sortedWords, 50, 'vocabulary')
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
    hasFilters: hasPreferences || flaggedOnly || !folderSelection.isAllSelected,
    resetPage,
    changeSearch(value: string) {
      update({query:value})
      resetPage()
    },
    changePartFilter(parts: PartOfSpeech[]) {
      update({categories:parts})
      resetPage()
    },
    clearFilters() {
      resetPage()
      reset()
      folderPanePreferences.setFlaggedOnly(false)
      selection.clearSelection()
      folderSelection.selectAll()
    },
    changeSort(field: VocabularySortField) {
      resetPage()
      update({sort:{ field, direction: field === 'createdAt' ? 'desc' : 'asc' }})
    },
    toggleColumnSort(field: VocabularySortField) {
      resetPage()
      update({sort:nextLibrarySort(sort,field)})
    },
    reverseSort() {
      resetPage()
      update({sort:{...sort,direction:sort.direction === 'asc' ? 'desc' : 'asc'}})
    }
  }
}
