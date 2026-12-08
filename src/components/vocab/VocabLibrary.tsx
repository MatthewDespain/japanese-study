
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
  X,
  FolderPlus
} from 'lucide-react'

import type {
  VocabularyWord,
  VocabularyInput
} from '../../types/vocab'

import {
  COURSES
} from '../../data/courses'

import {
  PARTS_OF_SPEECH,
  normalizePartOfSpeech
} from '../../data/partsOfSpeech'

import {
  getPlainReading,
  getRomaji,
  normalizeSearch
} from '../../utils/furigana'

import {
  useFolders
} from '../../hooks/useFolders'

import {
  useFolderSelection
} from '../../hooks/useFolderSelection'

import VocabForm from './VocabForm'
import FuriganaText from './FuriganaText'
import FolderExplorer from './folders/FolderExplorer'


// ========================================
// Component types
// ========================================

interface VocabLibraryProps {
  words: VocabularyWord[]

  onAdd: (
    input: VocabularyInput
  ) => boolean

  onUpdate: (
    wordId: string,
    input: VocabularyInput
  ) => boolean

  onDelete: (
    wordId: string
  ) => boolean
}


type SortField =
  | 'japanese'
  | 'meaning'
  | 'partOfSpeech'
  | 'course'
  | 'lesson'
  | 'createdAt'


type SortDirection =
  | 'asc'
  | 'desc'


type FormState =
  | { mode: 'add' }
  | { mode: 'edit'; word: VocabularyWord }
  | null


// ========================================
// Table configuration
// ========================================

const columns: {
  field: SortField
  label: string
}[] = [
  {
    field: 'japanese',
    label: 'Japanese'
  },
  {
    field: 'meaning',
    label: 'English meaning'
  },
  {
    field: 'partOfSpeech',
    label: 'Part of speech'
  },
  {
    field: 'course',
    label: 'Course'
  },
  {
    field: 'lesson',
    label: 'Lesson'
  }
]


// ========================================
// Vocabulary library component
// ========================================

function VocabLibrary({
  words,
  onAdd,
  onUpdate,
  onDelete
}: VocabLibraryProps) {

  // ========================================
  // Search and sorting state
  // ========================================

  const [search, setSearch] =
    useState('')

  const [partFilter, setPartFilter] =
    useState('')

  const [sortField, setSortField] =
    useState<SortField>('createdAt')

  const [sortDirection, setSortDirection] =
    useState<SortDirection>('desc')


  // ========================================
  // Vocabulary form state
  // ========================================

  const [form, setForm] =
    useState<FormState>(null)

  const [organizingWord, setOrganizingWord] =
    useState<VocabularyWord | null>(null)


  // ========================================
  // Unified folder management
  // ========================================

  const folderManager = useFolders()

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
  // Vocabulary filtering
  // ========================================

  const query = normalizeSearch(search)

  const filteredWords = words.filter(word => {

    const plainReading =
      getPlainReading(word.furigana)

    const romaji =
      getRomaji(word.furigana)

    // Only Japanese, reading, romaji,
    // and English meaning are searchable.

    const searchableText = normalizeSearch(
      [
        word.japanese,
        plainReading,
        romaji,
        word.meaning
      ].join(' ')
    )

    const matchesSearch =
      searchableText.includes(query)

    const matchesPart =
      !partFilter ||
      normalizePartOfSpeech(
        word.partOfSpeech
      ) === partFilter

    const matchesFolder =
      selectedWordIds.has(word.id)

    return (
      matchesSearch &&
      matchesPart &&
      matchesFolder
    )
  })


  // ========================================
  // Vocabulary sorting
  // ========================================

  const sortedWords = [...filteredWords].sort(
    (a, b) => {

      let comparison = 0

      switch (sortField) {

        case 'createdAt':

          comparison =
            a.createdAt - b.createdAt

          break


        case 'japanese':

          comparison = getPlainReading(
            a.furigana
          ).localeCompare(
            getPlainReading(b.furigana),
            'ja',
            { numeric: true }
          )

          // Use written Japanese as a tiebreaker.

          if (comparison === 0) {
            comparison =
              a.japanese.localeCompare(
                b.japanese,
                'ja'
              )
          }

          break


        case 'partOfSpeech':

          comparison = normalizePartOfSpeech(
            a.partOfSpeech
          ).localeCompare(
            normalizePartOfSpeech(
              b.partOfSpeech
            ),
            'en'
          )

          break


        case 'course': {

          const courseIndexA =
            COURSES.findIndex(
              course => course.id === a.course
            )

          const courseIndexB =
            COURSES.findIndex(
              course => course.id === b.course
            )

          const normalizedIndexA =
            courseIndexA === -1
              ? COURSES.length
              : courseIndexA

          const normalizedIndexB =
            courseIndexB === -1
              ? COURSES.length
              : courseIndexB

          comparison =
            normalizedIndexA -
            normalizedIndexB

          // Sort by lesson within the same course.

          if (comparison === 0) {
            comparison =
              a.lesson.localeCompare(
                b.lesson,
                'en',
                { numeric: true }
              )
          }

          break
        }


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
      }

      return sortDirection === 'asc'
        ? comparison
        : -comparison
    }
  )


  // ========================================
  // Filter management
  // ========================================

  const hasFilters = Boolean(
    search ||
    partFilter ||
    !folderSelection.isAllSelected
  )


  function clearFilters() {

    setSearch('')
    setPartFilter('')

    folderSelection.selectAll()
  }


  // ========================================
  // Sorting management
  // ========================================

  function handleSort(
    field: SortField
  ) {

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
  // Vocabulary creation and editing
  // ========================================

  function handleSave(
    input: VocabularyInput
  ): boolean {

    if (form?.mode === 'edit') {
      return onUpdate(
        form.word.id,
        input
      )
    }

    return onAdd(input)
  }


  // ========================================
  // Vocabulary deletion
  // ========================================

  function handleDelete(
    word: VocabularyWord
  ) {

    const confirmed = window.confirm(
      `Delete "${word.japanese}" (${word.meaning})?\n\n` +
      'Both flashcards and their review history ' +
      'will be permanently deleted.'
    )

    if (!confirmed) {
      return
    }

    const deleted = onDelete(word.id)

    if (deleted) {

      // Remove the deleted word from every
      // custom folder membership.

      folderManager.removeWordMemberships(
        word.id
      )

      if (organizingWord?.id === word.id) {
        setOrganizingWord(null)
      }
    }
  }


  // ========================================
  // Folder path retrieval
  // ========================================

  function getFolderPath(
    folderId: string
  ): string {

    return folderManager.getFolderPath(
      folderId
    )
  }


  // ========================================
  // Sort icon rendering
  // ========================================

  function renderSortIcon(
    field: SortField
  ) {

    if (sortField !== field) {
      return <ArrowUpDown size={13} />
    }

    return sortDirection === 'asc'
      ? <ArrowUp size={13} />
      : <ArrowDown size={13} />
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
            disabled
            title="Bulk import will be available in Milestone 3C"
          >
            <Upload size={16} />
            Import
          </button>

          <button
            type="button"
            className="primary-button"
            onClick={() =>
              setForm({ mode: 'add' })
            }
          >
            <Plus size={18} />
            Add word
          </button>

        </div>

      </div>


      {/* ========================================
          Folder storage errors
          ======================================== */}

      {folderManager.error && (
        <p
          className="vocab-error"
          role="alert"
        >
          {folderManager.error}
        </p>
      )}


      {/* ========================================
          Unified two-column library layout
          ======================================== */}

      <div className="vocab-library-layout">


        {/* ========================================
            Left panel: unified folder explorer
            ======================================== */}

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
            Right panel: vocabulary content
            ======================================== */}

        <div className="vocab-library-content">


          {/* ========================================
              Search and filtering toolbar
              ======================================== */}

          <div className="vocab-toolbar">


            {/* Search bar */}

            <div className="vocab-search">

              <Search
                size={18}
                strokeWidth={1.8}
              />

              <input
                type="search"
                placeholder="Search Japanese, romaji, or English..."
                aria-label="Search vocabulary"
                value={search}
                onChange={event =>
                  setSearch(event.target.value)
                }
              />

            </div>


            {/* Part-of-speech filter */}

            <div className="vocab-filters">

              <select
                aria-label="Filter by part of speech"
                value={partFilter}
                onChange={event =>
                  setPartFilter(
                    event.target.value
                  )
                }
              >

                <option value="">
                  All parts of speech
                </option>

                {PARTS_OF_SPEECH.map(part => (
                  <option
                    key={part}
                    value={part}
                  >
                    {part}
                  </option>
                ))}

              </select>


              {/* Clear filters */}

              {hasFilters && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={clearFilters}
                >
                  <X size={15} />
                  Clear filters
                </button>
              )}

            </div>

          </div>


          {/* ========================================
              Vocabulary table
              ======================================== */}

          <div className="vocab-table-container">

            {sortedWords.length > 0 ? (

              <div className="vocab-table-scroll">

                <table className="vocab-table">


                  {/* Table headers */}

                  <thead>

                    <tr>

                      {columns.map(column => (

                        <th
                          key={column.field}
                          scope="col"
                          aria-sort={
                            sortField === column.field
                              ? sortDirection === 'asc'
                                ? 'ascending'
                                : 'descending'
                              : 'none'
                          }
                        >

                          <button
                            type="button"
                            className="table-sort-button"
                            onClick={() =>
                              handleSort(
                                column.field
                              )
                            }
                          >

                            {column.label}

                            {renderSortIcon(
                              column.field
                            )}

                          </button>

                        </th>

                      ))}

                      <th scope="col">
                        Actions
                      </th>

                    </tr>

                  </thead>


                  {/* Table rows */}

                  <tbody>

                    {sortedWords.map(word => (

                      <tr key={word.id}>


                        {/* Japanese with furigana */}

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


                        {/* Part of speech */}

                        <td>

                          <span className="vocab-pos-tag">

                            {normalizePartOfSpeech(
                              word.partOfSpeech
                            )}

                          </span>

                        </td>


                        {/* Academic course */}

                        <td>

                          {word.course || '—'}

                        </td>


                        {/* Academic lesson */}

                        <td>

                          {word.lesson || '—'}

                        </td>


                        {/* Vocabulary actions */}

                        <td>

                          <div className="vocab-row-actions">


                            {/* Organize into folders */}

                            <button
                              type="button"
                              className="icon-button"
                              title="Organize into folders"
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
                 Empty states
                 ======================================== */

              <div className="vocab-empty-state">

                {words.length === 0 ? (

                  <>

                    <Languages
                      size={40}
                      strokeWidth={1.4}
                    />

                    <h3>
                      Your vocabulary library is empty
                    </h3>

                    <p>
                      Add your first word to begin studying.
                    </p>

                    <button
                      type="button"
                      className="primary-button"
                      onClick={() =>
                        setForm({ mode: 'add' })
                      }
                    >
                      <Plus size={17} />
                      Add your first word
                    </button>

                  </>

                ) : (

                  <>

                    <Search
                      size={40}
                      strokeWidth={1.4}
                    />

                    <h3>
                      No matching vocabulary
                    </h3>

                    <p>
                      Try adjusting your search,
                      filters, or selected folders.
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


            {/* ========================================
                Table footer
                ======================================== */}

            <div className="vocab-table-footer">

              Showing {sortedWords.length} of {words.length}{' '}
              {words.length === 1 ? 'word' : 'words'}

            </div>

          </div>

        </div>

      </div>


      {/* ========================================
          Vocabulary folder assignment panel
          ======================================== */}

      {organizingWord && (

        <section className="card folder-assignment">


          {/* Assignment header */}

          <div className="vocab-section-header">

            <div>

              <h2>Organize vocabulary</h2>

              <p>
                Select folders for{' '}
                {organizingWord.japanese}{' '}
                ({organizingWord.meaning}).
              </p>

            </div>

            <button
              type="button"
              className="icon-button"
              aria-label="Close folder assignment"
              onClick={() =>
                setOrganizingWord(null)
              }
            >
              <X size={20} />
            </button>

          </div>


          {/* Academic location */}

          <div>

            <p>
              <strong>Academic location: </strong>

              {organizingWord.course &&
               organizingWord.lesson
                ? `${organizingWord.course} / ${organizingWord.lesson}`
                : 'None'}
            </p>

          </div>


          {/* Custom folder memberships */}

          {folderManager.folders.length === 0 ? (

            <p>
              Create a custom folder first
              using the folder explorer.
            </p>

          ) : (

            [...folderManager.folders]
              .sort((a, b) =>
                getFolderPath(a.id).localeCompare(
                  getFolderPath(b.id),
                  undefined,
                  {
                    numeric: true,
                    sensitivity: 'base'
                  }
                )
              )
              .map(folder => (

                <label
                  key={folder.id}
                  className="folder-assignment-option"
                >

                  <input
                    type="checkbox"
                    checked={
                      folderManager
                        .getWordFolderIds(
                          organizingWord.id
                        )
                        .includes(folder.id)
                    }
                    onChange={() =>
                      folderManager.toggleMembership(
                        organizingWord.id,
                        folder.id
                      )
                    }
                  />

                  <span>

                    {getFolderPath(folder.id)}

                  </span>

                </label>

              ))

          )}


          {/* Assignment information */}

          <p>
            Vocabulary can belong to multiple folders.
            Flashcard progress is shared across all
            folder memberships.
          </p>


          {/* Finish assignment */}

          <button
            type="button"
            className="primary-button"
            onClick={() =>
              setOrganizingWord(null)
            }
          >
            Done
          </button>

        </section>

      )}


      {/* ========================================
          Add/Edit vocabulary modal
          ======================================== */}

      {form && (

        <VocabForm
          word={
            form.mode === 'edit'
              ? form.word
              : undefined
          }

          words={words}

          onSave={handleSave}

          onClose={() =>
            setForm(null)
          }
        />

      )}

    </section>
  )
}

export default VocabLibrary
