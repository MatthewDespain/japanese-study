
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

import { COURSES } from '../../data/courses'

import {
  PARTS_OF_SPEECH,
  normalizePartOfSpeech
} from '../../data/partsOfSpeech'

import { useFolders } from '../../hooks/useFolders'

import VocabForm from './VocabForm'
import CourseSelector from './CourseSelector'
import type { CourseSelection } from './CourseSelector'
import FuriganaText from './FuriganaText'
import FolderTree from './FolderTree'

import {
  getPlainReading,
  getRomaji,
  normalizeSearch
} from '../../utils/furigana'


// ========================================
// Types and configuration
// ========================================

interface VocabLibraryProps {
  words: VocabularyWord[]

  onAdd: (input: VocabularyInput) => boolean

  onUpdate: (
    wordId: string,
    input: VocabularyInput
  ) => boolean

  onDelete: (wordId: string) => boolean
}

type SortField =
  | 'japanese'
  | 'meaning'
  | 'partOfSpeech'
  | 'course'
  | 'lesson'
  | 'createdAt'

type SortDirection = 'asc' | 'desc'

type FormState =
  | { mode: 'add' }
  | { mode: 'edit'; word: VocabularyWord }
  | null

const columns: {
  field: SortField
  label: string
}[] = [
  { field: 'japanese', label: 'Japanese' },
  { field: 'meaning', label: 'English meaning' },
  { field: 'partOfSpeech', label: 'Part of speech' },
  { field: 'course', label: 'Course' },
  { field: 'lesson', label: 'Lesson' }
]

const emptyLocationFilter: CourseSelection = {
  course: '',
  lessons: []
}


// ========================================
// Vocabulary Library component
// ========================================

function VocabLibrary({
  words,
  onAdd,
  onUpdate,
  onDelete
}: VocabLibraryProps) {

  // ========================================
  // State
  // ========================================

  // Search state
  const [search, setSearch] = useState('')

  // Course and lesson filters
  const [locationFilter, setLocationFilter] =
    useState<CourseSelection>({
      ...emptyLocationFilter
    })

  // Part-of-speech filter
  const [partFilter, setPartFilter] =
    useState('')

  // Sorting state
  const [sortField, setSortField] =
    useState<SortField>('createdAt')

  const [sortDirection, setSortDirection] =
    useState<SortDirection>('desc')

  // Add/Edit Word modal state
  const [form, setForm] =
    useState<FormState>(null)

  // Custom folder management
  const folderManager = useFolders()

  // Currently selected custom folder
  const [selectedFolderId, setSelectedFolderId] =
    useState<string | null>(null)

  // Vocabulary being assigned to folders
  const [organizingWord, setOrganizingWord] =
    useState<VocabularyWord | null>(null)


  // ========================================
  // Search and filtering
  // ========================================

  // Use the six standardized categories.
  const partsOfSpeech = PARTS_OF_SPEECH

  // Normalize the search query.
  const query = normalizeSearch(search)

  // Retrieve all vocabulary belonging to
  // the selected folder and its descendants.
  const selectedFolderWordIds =
    selectedFolderId
      ? new Set(
          folderManager.getFolderWordIds(
            selectedFolderId
          )
        )
      : null

  // Apply all active filters.
  const filteredWords = words.filter(word => {

    const plainReading =
      getPlainReading(word.furigana)

    const romaji =
      getRomaji(word.furigana)

    // Search vocabulary content only.
    // Metadata is handled by dedicated filters.
    const searchableText = normalizeSearch([
      word.japanese,
      plainReading,
      romaji,
      word.meaning
    ].join(' '))

    const matchesSearch =
      searchableText.includes(query)

    // Filter by selected course.
    const matchesCourse =
      !locationFilter.course ||
      word.course === locationFilter.course

    // An empty lesson array means that
    // no lessons are selected.
    //
    // If no course is selected, however,
    // vocabulary from all courses is allowed.
    const matchesLesson =
      !locationFilter.course ||
      locationFilter.lessons.includes(word.lesson)

    // Normalize older part-of-speech values.
    const matchesPart =
      !partFilter ||
      normalizePartOfSpeech(word.partOfSpeech) ===
        partFilter

    // Filter by custom folder membership.
    const matchesFolder =
      selectedFolderWordIds === null ||
      selectedFolderWordIds.has(word.id)

    return (
      matchesSearch &&
      matchesCourse &&
      matchesLesson &&
      matchesPart &&
      matchesFolder
    )
  })


  // ========================================
  // Sorting
  // ========================================

  const sortedWords = [...filteredWords].sort(
    (a, b) => {
      let comparison: number

      if (sortField === 'createdAt') {

        // Sort by creation timestamp.
        comparison =
          a.createdAt - b.createdAt

      } else if (sortField === 'japanese') {

        // Sort Japanese words by kana reading.
        comparison = getPlainReading(
          a.furigana
        ).localeCompare(
          getPlainReading(b.furigana),
          'ja',
          { numeric: true }
        )

        // Use Japanese spelling as a tiebreaker.
        if (comparison === 0) {
          comparison = a.japanese.localeCompare(
            b.japanese,
            'ja'
          )
        }

      } else if (sortField === 'course') {

        // Sort courses in curriculum order.
        const courseA = COURSES.findIndex(
          course => course.id === a.course
        )

        const courseB = COURSES.findIndex(
          course => course.id === b.course
        )

        comparison =
          (courseA === -1 ? COURSES.length : courseA) -
          (courseB === -1 ? COURSES.length : courseB)

        // Sort by lesson when courses match.
        if (comparison === 0) {
          comparison = a.lesson.localeCompare(
            b.lesson,
            'en',
            { numeric: true }
          )
        }

      } else if (sortField === 'partOfSpeech') {

        // Sort using the simplified categories.
        comparison = normalizePartOfSpeech(
          a.partOfSpeech
        ).localeCompare(
          normalizePartOfSpeech(b.partOfSpeech),
          'en',
          { sensitivity: 'base' }
        )

      } else {

        // Numeric sorting ensures Lesson 2
        // appears before Lesson 10.
        comparison = a[sortField].localeCompare(
          b[sortField],
          'en',
          {
            numeric: true,
            sensitivity: 'base'
          }
        )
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
    locationFilter.course ||
    locationFilter.lessons.length > 0 ||
    partFilter ||
    selectedFolderId
  )

  // Reset all filters.
  function clearFilters() {
    setSearch('')
    setPartFilter('')
    setSelectedFolderId(null)

    setLocationFilter({
      course: '',
      lessons: []
    })
  }

  // Select a course or its lessons.
  function handleLocationChange(
    selection: CourseSelection
  ) {
    setLocationFilter(selection)

    // Academic folders and custom folders
    // are independent navigation locations.
    setSelectedFolderId(null)
  }

  // Select a custom folder.
  function handleFolderSelect(
    folderId: string | null
  ) {
    setSelectedFolderId(folderId)

    // Clear academic filters when navigating
    // into a custom folder.
    setLocationFilter({
      course: '',
      lessons: []
    })
  }

  // Change the active sorting column.
  function handleSort(field: SortField) {
    if (sortField === field) {

      setSortDirection(previous =>
        previous === 'asc' ? 'desc' : 'asc'
      )

    } else {

      setSortField(field)
      setSortDirection('asc')

    }
  }


  // ========================================
  // Vocabulary management
  // ========================================

  // Save a new or edited vocabulary word.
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

  // Confirm permanent vocabulary deletion.
  function handleDelete(word: VocabularyWord) {
    const confirmed = window.confirm(
      `Delete "${word.japanese}" (${word.meaning})?\n\n` +
      'Both flashcards and their study history ' +
      'will also be permanently deleted.'
    )

    if (confirmed && onDelete(word.id)) {

      // Remove references to the deleted word
      // from every custom folder.
      folderManager.removeWordMemberships(
        word.id
      )

      // Close the organization panel if it
      // was displaying the deleted word.
      if (organizingWord?.id === word.id) {
        setOrganizingWord(null)
      }
    }
  }


  // ========================================
  // Custom folder management
  // ========================================

  // Delete a folder and all its descendants.
  function handleFolderDelete(
    folderId: string
  ): boolean {

    const deletedIds =
      folderManager.getDescendantIds(folderId)

    const success =
      folderManager.deleteFolder(folderId)

    // Return to All vocabulary if the
    // selected folder was deleted.
    if (
      success &&
      selectedFolderId &&
      deletedIds.includes(selectedFolderId)
    ) {
      setSelectedFolderId(null)
    }

    return success
  }

  // Retrieve the full path of a folder.
  //
  // Example:
  // Travel / Transportation / Trains
  function getFolderPath(
    folderId: string
  ): string {
    const names: string[] = []
    const visited = new Set<string>()

    let currentId: string | null = folderId

    while (
      currentId !== null &&
      !visited.has(currentId)
    ) {
      visited.add(currentId)

      const folder = folderManager.folders.find(
        item => item.id === currentId
      )

      if (!folder) {
        break
      }

      names.unshift(folder.name)

      currentId = folder.parentId
    }

    return names.join(' / ')
  }

  // Retrieve folder assignments for the
  // vocabulary currently being organized.
  const assignedFolderIds = new Set(
    organizingWord
      ? folderManager.getWordFolderIds(
          organizingWord.id
        )
      : []
  )

  // Sort folders by their full path.
  const sortedFolders = [
    ...folderManager.folders
  ].sort((a, b) =>
    getFolderPath(a.id).localeCompare(
      getFolderPath(b.id)
    )
  )


  // ========================================
  // Render library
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
          Academic course and lesson filters
          ======================================== */}

      <div className="vocab-location-filters">

        <CourseSelector
          mode="filter"
          value={locationFilter}
          onChange={handleLocationChange}
        />

      </div>


      {/* ========================================
          Custom folder tree
          ======================================== */}

      <FolderTree
        folders={folderManager.folders}
        selectedId={selectedFolderId}
        onSelect={handleFolderSelect}
        onCreate={folderManager.createFolder}
        onRename={folderManager.renameFolder}
        onDelete={handleFolderDelete}
      />


      {/* Folder management errors */}

      {folderManager.error && (
        <p
          className="vocab-error"
          role="alert"
        >
          {folderManager.error}
        </p>
      )}


      {/* ========================================
          Search and additional filters
          ======================================== */}

      <div className="vocab-toolbar">

        {/* Vocabulary search bar */}

        <div className="vocab-search">

          <Search size={18} />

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


        {/* Part-of-speech filter */}

        <div className="vocab-filters">

          <select
            value={partFilter}
            aria-label="Filter by part of speech"
            onChange={event =>
              setPartFilter(event.target.value)
            }
          >

            <option value="">
              All parts of speech
            </option>

            {partsOfSpeech.map(part => (
              <option
                key={part}
                value={part}
              >
                {part}
              </option>
            ))}

          </select>


          {/* Clear all filters */}

          {hasFilters && (
            <button
              type="button"
              className="icon-button"
              onClick={clearFilters}
              title="Clear filters"
              aria-label="Clear filters"
            >
              <X size={18} />
            </button>
          )}

        </div>

      </div>


      {/* ========================================
          Vocabulary table
          ======================================== */}

      <div className="vocab-table-container">

        <div className="vocab-table-scroll">

          <table className="vocab-table">

            {/* Sortable column headers */}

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
                        handleSort(column.field)
                      }
                    >

                      {column.label}

                      {sortField !== column.field ? (
                        <ArrowUpDown size={13} />
                      ) : sortDirection === 'asc' ? (
                        <ArrowUp size={13} />
                      ) : (
                        <ArrowDown size={13} />
                      )}

                    </button>

                  </th>
                ))}

                <th scope="col">
                  Actions
                </th>

              </tr>
            </thead>


            {/* Vocabulary entries */}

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


                  {/* Simplified part of speech */}

                  <td>
                    <span className="vocab-pos-tag">
                      {normalizePartOfSpeech(
                        word.partOfSpeech
                      )}
                    </span>
                  </td>


                  {/* Course */}

                  <td>
                    {word.course}
                  </td>


                  {/* Lesson */}

                  <td>
                    {word.lesson}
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
                        title="Edit word"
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
                        title="Delete word"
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


        {/* ========================================
            Empty states
            ======================================== */}

        {sortedWords.length === 0 && (

          <div className="vocab-empty-state">

            {words.length === 0 ? (

              <>
                <Languages
                  size={36}
                  strokeWidth={1.4}
                />

                <h3>
                  Your vocabulary library is empty
                </h3>

                <p>
                  Add your first Japanese word
                  to begin studying.
                </p>

                <button
                  type="button"
                  className="primary-button"
                  onClick={() =>
                    setForm({ mode: 'add' })
                  }
                >
                  <Plus size={16} />
                  Add your first word
                </button>
              </>

            ) : selectedFolderId &&
                selectedFolderWordIds?.size === 0 ? (

              <>
                <FolderPlus
                  size={36}
                  strokeWidth={1.4}
                />

                <h3>
                  This folder is empty
                </h3>

                <p>
                  Use the folder icon next to a vocabulary
                  word to add it to this folder.
                </p>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={clearFilters}
                >
                  Browse all vocabulary
                </button>
              </>

            ) : locationFilter.course &&
                locationFilter.lessons.length === 0 ? (

              <>
                <Languages
                  size={36}
                  strokeWidth={1.4}
                />

                <h3>
                  No lessons selected
                </h3>

                <p>
                  Select one or more lessons
                  to display their vocabulary.
                </p>
              </>

            ) : (

              <>
                <Search
                  size={32}
                  strokeWidth={1.4}
                />

                <h3>
                  No matching vocabulary
                </h3>

                <p>
                  Try a different search or adjust
                  your filters.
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

          Showing {sortedWords.length} of {words.length}
          {' '}
          {words.length === 1 ? 'word' : 'words'}

        </div>

      </div>


      {/* ========================================
          Folder assignment panel
          ======================================== */}

      {organizingWord && (

        <section className="card folder-assignment">

          <div className="vocab-section-header">

            <div>
              <h2>Organize vocabulary</h2>

              <p>
                Select folders for
                {' '}
                {organizingWord.japanese}
                {' '}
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
              <X size={18} />
            </button>

          </div>


          {/* No custom folders */}

          {sortedFolders.length === 0 && (
            <p>
              Create a custom folder first.
            </p>
          )}


          {/* Folder membership checkboxes */}

          {sortedFolders.map(folder => {

            const assigned =
              assignedFolderIds.has(folder.id)

            return (
              <label
                key={folder.id}
                className="folder-assignment-option"
              >

                <input
                  type="checkbox"
                  checked={assigned}
                  onChange={() =>
                    folderManager.toggleMembership(
                      organizingWord.id,
                      folder.id
                    )
                  }
                />

                {getFolderPath(folder.id)}

              </label>
            )
          })}


          {/* Close assignment panel */}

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
          Add/Edit Word modal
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
          onClose={() => setForm(null)}
        />
      )}

    </section>
  )
}

export default VocabLibrary
