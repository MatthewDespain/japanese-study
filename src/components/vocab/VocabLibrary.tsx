
import { useState } from 'react'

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

import { COURSES } from '../../data/courses'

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
import { useVocabularySelection } from '../../hooks/useVocabularySelection'

import VocabForm from './VocabForm'
import FuriganaText from './FuriganaText'
import PartOfSpeechPicker from './PartOfSpeechPicker'
import PartOfSpeechTags from './PartOfSpeechTags'
import VocabAssignmentDialog from './VocabAssignmentDialog'
import VocabBulkAssignmentDialog from './VocabBulkAssignmentDialog'
import VocabBulkDeleteDialog from './VocabBulkDeleteDialog'
import FolderExplorer from './folders/FolderExplorer'
import VocabImportDialog from './import/VocabImportDialog'
import VocabularySelectionCheckbox from './VocabularySelectionCheckbox'
import VocabularySelectionToolbar from './VocabularySelectionToolbar'

import '../../styles/vocabSelection.css'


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
  | 'course'
  | 'lesson'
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

        // Sort academic courses.

        case 'course': {
          const courseIndexA = COURSES.findIndex(
            course => course.id === a.course
          )

          const courseIndexB = COURSES.findIndex(
            course => course.id === b.course
          )

          const orderA =
            courseIndexA === -1
              ? COURSES.length
              : courseIndexA

          const orderB =
            courseIndexB === -1
              ? COURSES.length
              : courseIndexB

          comparison = orderA - orderB

          // Sort by lesson when courses match.

          if (comparison === 0) {
            comparison = a.lesson.localeCompare(
              b.lesson,
              'en',
              {
                numeric: true,
                sensitivity: 'base'
              }
            )
          }

          break
        }

        // Sort lessons numerically.

        case 'lesson':
          comparison = a.lesson.localeCompare(
            b.lesson,
            'en',
            {
              numeric: true,
              sensitivity: 'base'
            }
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

  const selection = useVocabularySelection({
    allWordIds: words.map(word => word.id),
    visibleWordIds: sortedWords.map(word => word.id)
  })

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
        selection.toggleWord(word.id)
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

        <div className="vocab-library-actions">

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

      <div className="vocab-library-layout">

        {/* Unified folder explorer */}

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

          <div className="vocab-table-container">

            {sortedWords.length > 0 ? (

              <div className="vocab-table-scroll">

                <table className="vocab-table">

                  {/* Table header */}

                  <thead>

                    <tr>

                      <th scope="col" className="vocab-selection-cell">
                        <VocabularySelectionCheckbox
                          checked={selection.isAllVisibleSelected}
                          indeterminate={selection.isSomeVisibleSelected}
                          disabled={sortedWords.length === 0}
                          label="Select all displayed vocabulary"
                          onToggle={() => selection.toggleAllVisible()}
                        />
                      </th>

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


                      {/* Course */}

                      <th
                        scope="col"
                        aria-sort={getAriaSort('course')}
                      >

                        <button
                          type="button"
                          className="table-sort-button"
                          onClick={() =>
                            handleSort('course')
                          }
                        >
                          Course
                          {renderSortIcon('course')}
                        </button>

                      </th>


                      {/* Lesson */}

                      <th
                        scope="col"
                        aria-sort={getAriaSort('lesson')}
                      >

                        <button
                          type="button"
                          className="table-sort-button"
                          onClick={() =>
                            handleSort('lesson')
                          }
                        >
                          Lesson
                          {renderSortIcon('lesson')}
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
                        className={selection.isSelected(word.id)
                          ? 'vocab-row-selected'
                          : undefined}
                      >
                        <td className="vocab-selection-cell">
                          <VocabularySelectionCheckbox
                            checked={selection.isSelected(word.id)}
                            label={`Select ${word.japanese} (${word.meaning})`}
                            onToggle={shiftKey => {
                              if (shiftKey) {
                                selection.selectRange(word.id)
                              } else {
                                selection.toggleWord(word.id)
                              }
                            }}
                          />
                        </td>

                        {/* Japanese and Furigana */}

                        <td className="vocab-japanese">

                          <FuriganaText
                            japanese={word.japanese}
                            furigana={word.furigana}
                          />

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


                        {/* Course */}

                        <td>
                          {word.course || '—'}
                        </td>


                        {/* Lesson */}

                        <td>
                          {word.lesson || '—'}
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

              <div className="vocab-empty-state">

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

            <div className="vocab-table-footer">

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
