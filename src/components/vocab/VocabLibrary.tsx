
import { useState } from 'react'
import type { CSSProperties, KeyboardEvent, MouseEvent } from 'react'

import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Upload,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Languages,
  FolderPlus,
  AlertTriangle
} from 'lucide-react'

import type {
  VocabularyWord,
  VocabularyCard,
  VocabularyInput
} from '../../types/vocab'

import type {
  VocabularyFolderAssignment
} from '../../types/folderAssignment'

import type {
  ImportValidationResult,
  BulkImportResult
} from '../../types/vocabImport'

import type {
  PartOfSpeech
} from '../../data/partsOfSpeech'

import {
  parsePartsOfSpeech,
  normalizePartsOfSpeech
} from '../../data/partsOfSpeech'

import { buildVocabularyFolderDisplay, compareVocabularyFolders } from '../../utils/vocabularyFolderDisplay'
import VocabularyFolderTags from './VocabularyFolderTags'

import {
  getPlainReading,
  getRomaji,
  normalizeSearch
} from '../../utils/furigana'

import {
  getVocabularyAssignment,
  getDefaultAssignment,
  normalizeAssignment,
  applyFolderAssignment
} from '../../utils/folderAssignmentUtils'

import {
  executeBulkImport
} from '../../utils/vocabImportBatch'

import type {
  BulkAssignmentOperations,
  BulkAssignmentRequest,
  BulkAssignmentPlan,
  BulkAssignmentResult
} from '../../types/bulkFolderAssignment'
import { executeBulkAssignment } from '../../utils/executeBulkAssignment'
import type { BulkDeletionPlan, BulkDeletionResult, BulkDeletionOperations } from '../../types/bulkVocabularyDeletion'
import { executeBulkDeletion } from '../../utils/executeBulkDeletion'

import { useFolders } from '../../hooks/useFolders'
import { useFolderSelection } from '../../hooks/useFolderSelection'
import { useVocabularyRowSelection } from '../../hooks/useVocabularyRowSelection'

import VocabForm from './VocabForm'
import FuriganaText from './FuriganaText'
import PartOfSpeechPicker from './PartOfSpeechPicker'
import PartOfSpeechTags from './PartOfSpeechTags'
import VocabAssignmentDialog from './VocabAssignmentDialog'
import VocabBulkAssignmentDialog from './VocabBulkAssignmentDialog'
import VocabBulkDeleteDialog from './VocabBulkDeleteDialog'
import FolderExplorer from './folders/FolderExplorer'
import VocabImportDialog from './import/VocabImportDialog'
import VocabularySelectionToolbar from './VocabularySelectionToolbar'

import '../../styles/vocabSelection.css'
import '../../styles/vocabularyLibraryLayout.css'
import '../../styles/vocabularyRowSelection.css'


// ========================================
// Component properties
// ========================================

interface VocabLibraryProps {
  words: VocabularyWord[]
  cards: VocabularyCard[]
  getCurrentVocabularySnapshot: () => {
    words: readonly VocabularyWord[]
    cards: readonly VocabularyCard[]
  }
  onDeleteWords: BulkDeletionOperations['deleteWords']

  onAdd: (
    input: VocabularyInput,
    wordId?: string
  ) => boolean

  onAddWords: (
    inputs: VocabularyInput[],
    wordIds: string[]
  ) => boolean

  onUpdate: (
    wordId: string,
    input: VocabularyInput
  ) => boolean

  onDelete: (
    wordId: string
  ) => boolean

  canRepairMemberships: boolean
  getCurrentWords: () => readonly VocabularyWord[]
  onUpdateAcademicAssignments: BulkAssignmentOperations['updateAcademicAssignments']
  bulkManagementBlocked: boolean
  onBulkManagementBlocked: () => void
}


// ========================================
// Sorting types
// ========================================

type SortField =
  | 'japanese'
  | 'meaning'
  | 'partOfSpeech'
  | 'folders'
  | 'createdAt'

type SortDirection = 'asc' | 'desc'


// ========================================
// Vocabulary form state
// ========================================

type FormState =
  | {
      mode: 'add'
    }
  | {
      mode: 'edit'
      word: VocabularyWord
    }
  | null


// ========================================
// Vocabulary library component
// ========================================

export default function VocabLibrary({
  words,
  cards,
  getCurrentVocabularySnapshot,
  onDeleteWords,
  onAdd,
  onAddWords,
  onUpdate,
  onDelete,
  canRepairMemberships,
  getCurrentWords,
  onUpdateAcademicAssignments,
  bulkManagementBlocked,
  onBulkManagementBlocked
}: VocabLibraryProps) {

  // ========================================
  // Search and filter state
  // ========================================

  const [rowHeight, setRowHeight] = useState(72)
  const [folderWidth, setFolderWidth] = useState(280)

  function resizeFolders(width: number) {
    setFolderWidth(Math.min(520, Math.max(180, Math.round(width))))
  }

  const layoutStyle = {
    '--vocab-folder-width': `${folderWidth}px`,
    '--vocab-row-height': `${rowHeight}px`,
    '--vocab-row-padding': `${Math.round(4 + (rowHeight - 40) / 3)}px`
  } as CSSProperties

  const [search, setSearch] =
    useState('')

  const [partFilter, setPartFilter] =
    useState<PartOfSpeech[]>([])


  // ========================================
  // Sorting state
  // ========================================

  const [sortField, setSortField] =
    useState<SortField>('createdAt')

  const [sortDirection, setSortDirection] =
    useState<SortDirection>('desc')


  // ========================================
  // Modal state
  // ========================================

  const [form, setForm] =
    useState<FormState>(null)

  const [organizingWord, setOrganizingWord] =
    useState<VocabularyWord | null>(null)

  const [importOpen, setImportOpen] =
    useState(false)

  const [bulkAssignmentSelection, setBulkAssignmentSelection] =
    useState<{ ids: string[]; hiddenCount: number } | null>(null)

  const [bulkDeletionSelection, setBulkDeletionSelection] =
    useState<{ ids: string[]; hiddenCount: number } | null>(null)


  // ========================================
  // Folder management
  // ========================================

  const folderManager = useFolders()

  // Repair only memberships whose vocabulary IDs no longer exist.
  const validWordIds = new Set(words.map(word => word.id))
  const orphanedMembershipCount = folderManager.memberships.filter(
    membership => !validWordIds.has(membership.wordId)
  ).length
  const canRepairOrphans =
    canRepairMemberships && !folderManager.error && !bulkManagementBlocked

  function handleRepairMemberships() {
    if (!canRepairOrphans) return

    const currentWordIds = getCurrentWords().map(word => word.id)
    const currentIds = new Set(currentWordIds)
    const currentCount = folderManager.getCurrentFolderSnapshot().memberships.filter(
      membership => !currentIds.has(membership.wordId)
    ).length

    if (currentCount === 0) return

    if (!window.confirm(
      `Remove ${currentCount} orphaned folder membership(s)?\n\n` +
      'No vocabulary, flashcards, or folders will be deleted.'
    )) return

    if (!folderManager.removeOrphanedMemberships(currentWordIds)) {
      window.alert('Unable to repair folder memberships. No repair was confirmed. Inspect the storage error before retrying.')
    }
  }

  const folderSelection = useFolderSelection(
    folderManager.nodes
  )


  // ========================================
  // Retrieve selected folder vocabulary
  // ========================================

  const selectedFolderWords =
    folderManager.getSelectedFolderWords(
      folderSelection.selectedIds,
      words
    )

  const selectedWordIds = new Set(
    selectedFolderWords.map(word => word.id)
  )


  // ========================================
  // Normalize search query
  // ========================================

  const query = normalizeSearch(search)


  // ========================================
  // Filter vocabulary
  // ========================================

  const filteredWords = words.filter(word => {

    // Use written Japanese when Furigana
    // is not provided.

    const searchableReading =
      word.furigana.trim() || word.japanese

    // Search Japanese, readings, Romaji,
    // and English meanings only.

    const searchableText = normalizeSearch([
      word.japanese,
      getPlainReading(searchableReading),
      getRomaji(searchableReading),
      word.meaning
    ].join(' '))

    const matchesSearch =
      !query || searchableText.includes(query)

    // Multiple parts-of-speech filtering.
    // A word must match at least one selected
    // category.

    const wordParts = parsePartsOfSpeech(
      word.partOfSpeech
    )

    const matchesPart =
      partFilter.length === 0 ||
      partFilter.some(
        part => wordParts.includes(part)
      )

    // Unified folder filtering.

    const matchesFolder =
      selectedWordIds.has(word.id)

    return (
      matchesSearch &&
      matchesPart &&
      matchesFolder
    )
  })


  // ========================================
  // Sort filtered vocabulary
  // ========================================

  const folderDisplay = buildVocabularyFolderDisplay(words, folderManager.nodes, folderManager.memberships)

  const sortedWords = [...filteredWords].sort(
    (a, b) => {

      let comparison = 0

      switch (sortField) {

        // Sort Japanese by reading.

        case 'japanese': {
          const readingA = getPlainReading(
            a.furigana.trim() || a.japanese
          )

          const readingB = getPlainReading(
            b.furigana.trim() || b.japanese
          )

          comparison = readingA.localeCompare(
            readingB,
            'ja',
            {
              numeric: true,
              sensitivity: 'base'
            }
          )

          // Use written Japanese to break ties.

          if (comparison === 0) {
            comparison = a.japanese.localeCompare(
              b.japanese,
              'ja',
              {
                numeric: true
              }
            )
          }

          break
        }

        // Sort English meaning.

        case 'meaning':
          comparison = a.meaning.localeCompare(
            b.meaning,
            'en',
            {
              numeric: true,
              sensitivity: 'base'
            }
          )

          break

        // Sort multiple parts of speech.

        case 'partOfSpeech':
          comparison = normalizePartsOfSpeech(
            a.partOfSpeech
          ).localeCompare(
            normalizePartsOfSpeech(
              b.partOfSpeech
            ),
            'en',
            {
              sensitivity: 'base'
            }
          )

          break

        // Sort by direct folder assignments.
        case 'folders':
          comparison = compareVocabularyFolders(
            folderDisplay.get(a.id) ?? [],
            folderDisplay.get(b.id) ?? []
          )
          break

        // Sort creation date.

        case 'createdAt':
          comparison =
            a.createdAt - b.createdAt

          break
      }

      return sortDirection === 'asc'
        ? comparison
        : -comparison
    }
  )


  // ========================================
  // Vocabulary row selection
  // ========================================

  const selection = useVocabularyRowSelection({
    allWordIds: words.map(word => word.id),
    visibleWordIds: sortedWords.map(word => word.id)
  })

  function handleRowClick(event: MouseEvent<HTMLTableRowElement>, id: string) {
    if (event.target instanceof Element && event.target.closest('button, input, a, summary, select, textarea, [role="button"]')) return
    event.currentTarget.focus({ preventScroll: true })
    selection.selectWord(id, event.ctrlKey || event.metaKey, event.shiftKey)
  }

  function handleTableKeyDown(event: KeyboardEvent<HTMLTableElement>) {
    if (!(event.target instanceof HTMLElement)) return
    if (event.target !== event.currentTarget && !event.target.matches('tbody tr[data-word-id]')) return
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      selection.selectAllVisible()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      selection.clearSelection()
    } else if (event.target.dataset.wordId && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault()
      selection.selectWord(event.target.dataset.wordId, event.ctrlKey || event.metaKey, event.shiftKey)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const rows = Array.from(event.currentTarget.querySelectorAll<HTMLTableRowElement>('tbody tr[data-word-id]'))
      const index = rows.findIndex(row => row === event.target)
      const next = rows[index < 0 ? 0 : index + (event.key === 'ArrowDown' ? 1 : -1)]
      if (!next) return
      event.preventDefault()
      next.focus()
      if (event.shiftKey && next.dataset.wordId) {
        selection.selectWord(next.dataset.wordId, event.ctrlKey || event.metaKey, true)
      }
    }
  }

  const canMutateSelected =
    selection.selectedCount > 0 &&
    canRepairMemberships &&
    !folderManager.error &&
    !bulkManagementBlocked

  function openBulkAssignment() {
    if (!canMutateSelected) return

    setBulkAssignmentSelection({
      ids: [...selection.selectedIds],
      hiddenCount: selection.hiddenSelectedCount
    })
  }

  function handleBulkAssignment(
    request: BulkAssignmentRequest,
    reviewedPlan: BulkAssignmentPlan
  ): BulkAssignmentResult {
    if (bulkManagementBlocked || !bulkAssignmentSelection) {
      return {
        success: false,
        error: 'Bulk organization is unavailable. Reload and inspect your saved assignments before retrying.'
      }
    }

    const result = executeBulkAssignment({
      selectedIds: bulkAssignmentSelection.ids,
      request,
      reviewedPlan,
      getCurrentWords,
      getCurrentFolderSnapshot: folderManager.getCurrentFolderSnapshot,
      operations: {
        updateAcademicAssignments: onUpdateAcademicAssignments,
        updateCustomMemberships: folderManager.updateCustomMemberships
      }
    })

    if (result.success) {
      selection.clearSelection()
    } else if (result.rollbackFailed) {
      onBulkManagementBlocked()
    }

    return result
  }

  function openBulkDeletion() {
    if (!canMutateSelected) return

    setBulkDeletionSelection({
      ids: [...selection.selectedIds],
      hiddenCount: selection.hiddenSelectedCount
    })
  }

  function handleBulkDeletion(
    reviewedPlan: BulkDeletionPlan
  ): BulkDeletionResult {
    if (bulkManagementBlocked || !bulkDeletionSelection) {
      return {
        success: false,
        error: 'Bulk deletion is unavailable. Reload and inspect saved data before retrying.'
      }
    }

    const result = executeBulkDeletion({
      selectedIds: bulkDeletionSelection.ids,
      reviewedPlan,
      getCurrentVocabularySnapshot,
      getCurrentFolderSnapshot: folderManager.getCurrentFolderSnapshot,
      operations: {
        deleteWords: onDeleteWords,
        updateCustomMemberships: folderManager.updateCustomMemberships
      }
    })

    if (result.success) {
      selection.clearSelection()
    } else if (result.rollbackFailed) {
      onBulkManagementBlocked()
    }

    return result
  }

  // ========================================
  // Determine whether filters are active
  // ========================================

  const hasFilters = Boolean(
    search ||
    partFilter.length > 0 ||
    !folderSelection.isAllSelected
  )


  // ========================================
  // Clear all filters
  // ========================================

  function clearFilters() {
    setSearch('')
    setPartFilter([])
    folderSelection.selectAll()
  }


  // ========================================
  // Handle sorting
  // ========================================

  function handleSort(field: SortField) {

    if (sortField === field) {

      setSortDirection(previous =>
        previous === 'asc'
          ? 'desc'
          : 'asc'
      )

    } else {

      setSortField(field)
      setSortDirection('asc')
    }
  }


  // ========================================
  // Save vocabulary and folder assignments
  // ========================================

  function saveVocabularyWithAssignment(
    input: VocabularyInput,
    assignment: VocabularyFolderAssignment,
    existingWord?: VocabularyWord
  ): string | null {

    // Validate folder assignments.

    const validAssignment = normalizeAssignment(
      assignment,
      folderManager.nodes
    )

    // Derive academic course and lesson.

    const finalInput = applyFolderAssignment(
      input,
      validAssignment,
      folderManager.nodes
    )

    // Determine vocabulary ID.

    const wordId =
      existingWord?.id ?? crypto.randomUUID()

    // Capture previous custom memberships.

    const previousCustomIds =
      folderManager.memberships
        .filter(
          membership =>
            membership.wordId === wordId
        )
        .map(
          membership =>
            membership.folderId
        )

    // Determine new custom memberships.

    const nextCustomIds =
      validAssignment.customFolderIds

    const membershipChanged =
      previousCustomIds.length !==
        nextCustomIds.length ||

      previousCustomIds.some(
        id => !nextCustomIds.includes(id)
      )

    // Save folder memberships first.

    if (membershipChanged) {

      const membershipsSaved =
        folderManager.setWordFolders(
          wordId,
          nextCustomIds
        )

      if (!membershipsSaved) {
        return (
          'Unable to save folder assignments. ' +
          'No vocabulary changes were saved.'
        )
      }
    }

    // Save vocabulary.

    const vocabularySaved = existingWord

      ? onUpdate(
          wordId,
          finalInput
        )

      : onAdd(
          finalInput,
          wordId
        )

    // Successful save.

    if (vocabularySaved) {
      return null
    }

    // Restore previous memberships if
    // vocabulary saving fails.

    if (membershipChanged) {

      const restored =
        folderManager.setWordFolders(
          wordId,
          previousCustomIds
        )

      if (!restored) {
        return (
          'Vocabulary could not be saved, and ' +
          'the previous folder assignments could ' +
          'not be restored. Folder assignments ' +
          'may have changed. Check browser storage ' +
          'before retrying.'
        )
      }
    }

    return (
      'Unable to save vocabulary. ' +
      'Previous folder assignments were preserved.'
    )
  }


  // ========================================
  // Handle Add/Edit vocabulary
  // ========================================

  function handleSave(
    input: VocabularyInput,
    assignment: VocabularyFolderAssignment
  ): string | null {

    const existingWord =
      form?.mode === 'edit'
        ? form.word
        : undefined

    return saveVocabularyWithAssignment(
      input,
      assignment,
      existingWord
    )
  }


  // ========================================
  // Handle assignment-only changes
  // ========================================

  function handleSaveAssignments(
    word: VocabularyWord,
    assignment: VocabularyFolderAssignment
  ): string | null {

    const input: VocabularyInput = {
      japanese: word.japanese,
      furigana: word.furigana,
      meaning: word.meaning,
      partOfSpeech: word.partOfSpeech,
      course: word.course,
      lesson: word.lesson
    }

    return saveVocabularyWithAssignment(
      input,
      assignment,
      word
    )
  }


  // ========================================
  // NEW: Handle bulk vocabulary import
  // ========================================

  function handleBulkImport(
    result: ImportValidationResult,
    assignment: VocabularyFolderAssignment
  ): BulkImportResult {

    return executeBulkImport({
      result,

      assignment,

      nodes: folderManager.nodes,

      existingWords: words,

      operations: {
        addWords: onAddWords,

        assignImportedWords:
          folderManager.assignImportedWords,

        removeImportedWordMemberships:
          folderManager.removeImportedWordMemberships
      }
    })
  }


  // ========================================
  // Handle vocabulary deletion
  // ========================================

  function handleDelete(word: VocabularyWord) {

    const confirmed = window.confirm(
      `Delete "${word.japanese}"?\n\n` +
      'This will permanently remove the vocabulary ' +
      'entry, both flashcards, and their review history.'
    )

    if (!confirmed) {
      return
    }

    const deleted = onDelete(word.id)

    if (deleted) {
      if (selection.isSelected(word.id)) {
        selection.deselectWord(word.id)
      }

      folderManager.removeWordMemberships(
        word.id
      )

      if (organizingWord?.id === word.id) {
        setOrganizingWord(null)
      }
    }
  }


  // ========================================
  // Render sort indicator
  // ========================================

  function renderSortIcon(field: SortField) {

    if (sortField !== field) {
      return <ArrowUpDown size={13} />
    }

    return sortDirection === 'asc'
      ? <ArrowUp size={13} />
      : <ArrowDown size={13} />
  }


  // ========================================
  // Accessible sort state
  // ========================================

  function getAriaSort(
    field: SortField
  ): 'ascending' | 'descending' | 'none' {

    if (sortField !== field) {
      return 'none'
    }

    return sortDirection === 'asc'
      ? 'ascending'
      : 'descending'
  }


  // ========================================
  // Render vocabulary library
  // ========================================

  return (

    <section className="vocab-library">

      {/* ========================================
          Library header
          ======================================== */}

      <div className="vocab-section-header">

        <div>
          <h2>Vocabulary library</h2>

          <p>
            Manage your vocabulary and study materials.
          </p>
        </div>

        <div className="vocab-library-actions vocab-library-header-actions">

          <div className="vocab-row-height-control">
            <label htmlFor="vocab-row-height">Row height</label>
            <input
              id="vocab-row-height"
              type="range"
              min={40}
              max={100}
              step={2}
              value={rowHeight}
              onChange={event => setRowHeight(Number(event.target.value))}
              aria-valuetext={`${rowHeight} pixels target height`}
            />
            <output htmlFor="vocab-row-height">{rowHeight}px</output>
          </div>

          <button
            type="button"
            className="secondary-button"
            onClick={() => setImportOpen(true)}
          >
            <Upload size={16} />
            Import
          </button>

          <button
            type="button"
            className="primary-button"
            onClick={() =>
              setForm({
                mode: 'add'
              })
            }
          >
            <Plus size={17} />
            Add word
          </button>

        </div>

      </div>


      {/* ========================================
          Folder management errors
          ======================================== */}

      {folderManager.error && (

        <div
          className="vocab-error"
          role="alert"
        >
          {folderManager.error}
        </div>

      )}


      {canRepairMemberships && orphanedMembershipCount > 0 && (
        <div className="vocab-storage-warning">
          <AlertTriangle size={20} aria-hidden="true" />
          <div className="vocab-storage-warning-text" role="status">
            <strong>
              {orphanedMembershipCount.toLocaleString()} orphaned folder {orphanedMembershipCount === 1 ? 'membership' : 'memberships'} detected
            </strong>
            <p>
              Some folder memberships reference vocabulary that no longer exists.
              Repairing them will not delete vocabulary, flashcards, or folders.
            </p>
            {bulkManagementBlocked && (
              <p>Repair is blocked until the previous storage outcome has been inspected.</p>
            )}
          </div>
          <button
            type="button"
            className="secondary-button"
            disabled={!canRepairOrphans}
            onClick={handleRepairMemberships}
          >
            Repair memberships
          </button>
        </div>
      )}

      {/* ========================================
          Library layout
          ======================================== */}

      <div className="vocab-library-layout vocab-adjustable-layout" style={layoutStyle}>

        {/* Unified folder explorer */}

        <div className="vocab-resizable-folder-pane" id="vocab-folder-pane">
        <FolderExplorer
          nodes={folderManager.nodes}

          words={words}

          memberships={folderManager.memberships}

          getSelectionState={
            folderSelection.getSelectionState
          }

          onToggleSelection={
            folderSelection.toggleFolder
          }

          onNavigate={
            folderSelection.selectOnlyFolder
          }

          onCreate={
            folderManager.createFolder
          }

          onRename={
            folderManager.renameFolder
          }

          onMove={
            folderManager.moveFolder
          }

          onDelete={
            folderManager.deleteFolder
          }
        />
          <div
            className="vocab-folder-resize-handle"
            role="separator"
            aria-label="Resize folders pane"
            aria-orientation="vertical"
            aria-controls="vocab-folder-pane"
            aria-valuemin={180}
            aria-valuemax={520}
            aria-valuenow={folderWidth}
            aria-valuetext={`${folderWidth} pixels preferred width`}
            tabIndex={0}
            title="Drag to resize folders; double-click to reset"
            onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0) return
              event.preventDefault()
              event.currentTarget.focus()
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={event => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
              const pane = event.currentTarget.parentElement
              if (!pane) return
              const left = pane.getBoundingClientRect().left
              const layoutWidth = pane.parentElement?.clientWidth ?? 1200
              resizeFolders(Math.min(event.clientX - left, layoutWidth * 0.45))
            }}
            onPointerUp={event => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId)
              }
            }}
            onPointerCancel={event => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId)
              }
            }}
            onDoubleClick={() => resizeFolders(280)}
            onKeyDown={event => {
              const step = event.shiftKey ? 50 : 10
              switch (event.key) {
                case 'ArrowLeft': resizeFolders(folderWidth - step); break
                case 'ArrowRight': resizeFolders(folderWidth + step); break
                case 'Home': resizeFolders(180); break
                case 'End': resizeFolders(520); break
                default: return
              }
              event.preventDefault()
            }}
          />
        </div>


        {/* ========================================
            Vocabulary library content
            ======================================== */}

        <div className="vocab-library-content">

          {/* Search and filters */}

          <div className="vocab-toolbar">

            <div className="vocab-search">

              <Search size={17} />

              <input
                type="search"
                value={search}
                placeholder="Search Japanese, romaji, or English..."
                aria-label="Search vocabulary"
                onChange={event =>
                  setSearch(event.target.value)
                }
              />

            </div>


            {/* Multiple parts-of-speech filter */}

            <div className="vocab-pos-filter">

              <PartOfSpeechPicker
                value={partFilter}
                onChange={setPartFilter}
                placeholder="All parts of speech"
                label="Filter by part of speech"
              />

            </div>


            {/* Clear filters */}

            {hasFilters && (

              <button
                type="button"
                className="secondary-button"
                onClick={clearFilters}
              >
                Clear filters
              </button>

            )}

          </div>




          <VocabularySelectionToolbar
            selectedCount={selection.selectedCount}
            visibleSelectedCount={selection.visibleSelectedCount}
            hiddenSelectedCount={selection.hiddenSelectedCount}
            onClear={selection.clearSelection}
            onOrganize={canMutateSelected ? openBulkAssignment : undefined}
            onDelete={canMutateSelected ? openBulkDeletion : undefined}
          />

          {/* ========================================
              Vocabulary table
              ======================================== */}

          <div className="vocab-table-container" onClick={event => {
            if (event.target === event.currentTarget) selection.clearSelection()
          }}>

            {sortedWords.length > 0 ? (

              <div className="vocab-table-scroll" onClick={event => {
                if (event.target === event.currentTarget) selection.clearSelection()
              }}>

                <table
                  className="vocab-table vocab-row-selection-table"
                  tabIndex={0}
                  aria-label="Vocabulary. Click a row to select; Control or Command to toggle; Shift for a range."
                  onKeyDown={handleTableKeyDown}
                >

                  {/* Table header */}

                  <thead>

                    <tr>

                      {/* Japanese */}

                      <th
                        scope="col"
                        aria-sort={getAriaSort('japanese')}
                      >

                        <button
                          type="button"
                          className="table-sort-button"
                          onClick={() =>
                            handleSort('japanese')
                          }
                        >
                          Japanese
                          {renderSortIcon('japanese')}
                        </button>

                      </th>


                      {/* English meaning */}

                      <th
                        scope="col"
                        aria-sort={getAriaSort('meaning')}
                      >

                        <button
                          type="button"
                          className="table-sort-button"
                          onClick={() =>
                            handleSort('meaning')
                          }
                        >
                          Meaning
                          {renderSortIcon('meaning')}
                        </button>

                      </th>


                      {/* Part of speech */}

                      <th
                        scope="col"
                        aria-sort={getAriaSort('partOfSpeech')}
                      >

                        <button
                          type="button"
                          className="table-sort-button"
                          onClick={() =>
                            handleSort('partOfSpeech')
                          }
                        >
                          Part of speech
                          {renderSortIcon('partOfSpeech')}
                        </button>

                      </th>


                      {/* Unified folder assignments */}
                      <th scope="col" aria-sort={getAriaSort('folders')}>
                        <button type="button" className="table-sort-button" onClick={() => handleSort('folders')}>
                          Folders
                          {renderSortIcon('folders')}
                        </button>
                      </th>

                      {/* Actions */}

                      <th scope="col">
                        Actions
                      </th>

                    </tr>

                  </thead>


                  {/* ========================================
                      Table body
                      ======================================== */}

                  <tbody>

                    {sortedWords.map(word => (

                      <tr
                        key={word.id}
                        data-word-id={word.id}
                        tabIndex={0}
                        aria-label={`${word.japanese}, ${word.meaning}${selection.isSelected(word.id) ? ', selected' : ''}`}
                        onClick={event => handleRowClick(event, word.id)}
                        className={selection.isSelected(word.id)
                          ? 'vocab-row-selected'
                          : undefined}
                      >
                        {/* Japanese and Furigana */}

                        <td className="vocab-japanese">

                          <div className="vocab-japanese-centered">
                            <FuriganaText
                              japanese={word.japanese}
                              furigana={word.furigana}
                            />
                          </div>

                        </td>


                        {/* English meaning */}

                        <td className="vocab-meaning">
                          {word.meaning}
                        </td>


                        {/* Colored parts-of-speech tags */}

                        <td>

                          <PartOfSpeechTags
                            value={word.partOfSpeech}
                          />

                        </td>


                        {/* Direct folder assignments */}
                        <td className="vocab-folders-cell">
                          <VocabularyFolderTags tags={folderDisplay.get(word.id) ?? []} />
                        </td>

                        {/* Row actions */}

                        <td>

                          <div className="vocab-row-actions">

                            {/* Organize vocabulary */}

                            <button
                              type="button"
                              className="icon-button"
                              title="Organize vocabulary"
                              aria-label={
                                `Organize ${word.japanese}`
                              }
                              onClick={() =>
                                setOrganizingWord(word)
                              }
                            >
                              <FolderPlus size={16} />
                            </button>


                            {/* Edit vocabulary */}

                            <button
                              type="button"
                              className="icon-button"
                              title="Edit vocabulary"
                              aria-label={
                                `Edit ${word.japanese}`
                              }
                              onClick={() =>
                                setForm({
                                  mode: 'edit',
                                  word
                                })
                              }
                            >
                              <Pencil size={16} />
                            </button>


                            {/* Delete vocabulary */}

                            <button
                              type="button"
                              className="icon-button danger-button"
                              title="Delete vocabulary"
                              aria-label={
                                `Delete ${word.japanese}`
                              }
                              onClick={() =>
                                handleDelete(word)
                              }
                            >
                              <Trash2 size={16} />
                            </button>

                          </div>

                        </td>

                      </tr>

                    ))}

                  </tbody>

                </table>

              </div>

            ) : (

              /* ========================================
                 Empty vocabulary state
                 ======================================== */

              <div className="vocab-empty-state" onClick={event => {
                if (!(event.target instanceof Element) || !event.target.closest('button')) selection.clearSelection()
              }}>

                <Languages size={40} />

                {words.length === 0 ? (

                  <>

                    <h3>
                      Your vocabulary library is empty
                    </h3>

                    <p>
                      Add your first word or import
                      a vocabulary list to begin studying.
                    </p>

                    <div className="vocab-library-actions">

                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() =>
                          setImportOpen(true)
                        }
                      >
                        <Upload size={16} />
                        Import vocabulary
                      </button>

                      <button
                        type="button"
                        className="primary-button"
                        onClick={() =>
                          setForm({
                            mode: 'add'
                          })
                        }
                      >
                        <Plus size={16} />
                        Add your first word
                      </button>

                    </div>

                  </>

                ) : (

                  <>

                    <h3>
                      No matching vocabulary
                    </h3>

                    <p>
                      Try adjusting your search or filters.
                    </p>

                    <button
                      type="button"
                      className="secondary-button"
                      onClick={clearFilters}
                    >
                      Clear filters
                    </button>

                  </>

                )}

              </div>

            )}


            {/* Table footer */}

            <div className="vocab-table-footer" onClick={() => selection.clearSelection()}>

              Showing {sortedWords.length} of {words.length}

              {' '}

              {words.length === 1
                ? 'word'
                : 'words'}

              {selection.selectedCount > 0 && (
                <> · {selection.selectedCount.toLocaleString()} selected</>
              )}

            </div>

          </div>

        </div>

      </div>


      {/* ========================================
          Add/Edit vocabulary modal
          ======================================== */}

      {form && (

        <VocabForm

          key={
            form.mode === 'edit'
              ? form.word.id
              : 'add-vocabulary'
          }

          word={
            form.mode === 'edit'
              ? form.word
              : undefined
          }

          words={words}

          nodes={folderManager.nodes}

          initialAssignment={
            form.mode === 'edit'

              ? getVocabularyAssignment(
                  form.word,
                  folderManager.nodes,
                  folderManager.memberships
                )

              : getDefaultAssignment(
                  folderSelection.currentFolderId,
                  folderManager.nodes
                )
          }

          onSave={handleSave}

          onClose={() => setForm(null)}

        />

      )}


      {/* ========================================
          Organize vocabulary modal
          ======================================== */}

      {organizingWord && (

        <VocabAssignmentDialog

          key={organizingWord.id}

          word={organizingWord}

          nodes={folderManager.nodes}

          initialAssignment={
            getVocabularyAssignment(
              organizingWord,
              folderManager.nodes,
              folderManager.memberships
            )
          }

          onSave={assignment =>
            handleSaveAssignments(
              organizingWord,
              assignment
            )
          }

          onClose={() =>
            setOrganizingWord(null)
          }

        />

      )}


      {/* Bulk deletion modal */}
      {bulkDeletionSelection && (
        <VocabBulkDeleteDialog
          selectedIds={bulkDeletionSelection.ids}
          hiddenSelectedCount={bulkDeletionSelection.hiddenCount}
          words={words}
          cards={cards}
          nodes={folderManager.nodes}
          memberships={folderManager.memberships}
          onDelete={handleBulkDeletion}
          onBlocked={onBulkManagementBlocked}
          onClose={() => setBulkDeletionSelection(null)}
        />
      )}

      {/* Bulk organization modal */}
      {bulkAssignmentSelection && (
        <VocabBulkAssignmentDialog
          selectedIds={bulkAssignmentSelection.ids}
          hiddenSelectedCount={bulkAssignmentSelection.hiddenCount}
          words={words}
          nodes={folderManager.nodes}
          memberships={folderManager.memberships}
          onApply={handleBulkAssignment}
          onBlocked={onBulkManagementBlocked}
          onClose={() => setBulkAssignmentSelection(null)}
        />
      )}

      {/* ========================================
          Bulk vocabulary import modal
          ======================================== */}

      {importOpen && (

        <VocabImportDialog

          words={words}

          nodes={folderManager.nodes}

          initialAssignment={
            getDefaultAssignment(
              folderSelection.currentFolderId,
              folderManager.nodes
            )
          }

          onImport={handleBulkImport}

          onClose={() =>
            setImportOpen(false)
          }

        />

      )}

    </section>

  )
}
