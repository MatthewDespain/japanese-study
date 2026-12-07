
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
  X
} from 'lucide-react'

import type {
  VocabularyWord,
  VocabularyInput
} from '../../types/vocab'

import { COURSES } from '../../data/courses'

import VocabForm from './VocabForm'
import CourseSelector from './CourseSelector'
import type { CourseSelection } from './CourseSelector'
import FuriganaText from './FuriganaText'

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

  // Search state
  const [search, setSearch] = useState('')

  // Course and multi-lesson filters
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


  // ========================================
  // Search and filtering
  // ========================================

  const partsOfSpeech = [
    ...new Set(
      words.map(word => word.partOfSpeech)
    )
  ].sort()

  const query = normalizeSearch(search)

  const filteredWords = words.filter(word => {

    const plainReading =
      getPlainReading(word.furigana)

    const romaji =
      getRomaji(word.furigana)

    // Search Japanese, kana, romaji,
    // English meaning, and metadata.
    const searchableText = normalizeSearch([
      word.japanese,
      plainReading,
      romaji,
      word.meaning,
      word.partOfSpeech,
      word.course,
      word.lesson
    ].join(' '))

    const matchesSearch =
      searchableText.includes(query)

    const matchesCourse =
      !locationFilter.course ||
      word.course === locationFilter.course

    // An empty lesson selection means all lessons.
    const matchesLesson =
      locationFilter.lessons.length === 0 ||
      locationFilter.lessons.includes(word.lesson)

    const matchesPart =
      !partFilter ||
      word.partOfSpeech === partFilter

    return (
      matchesSearch &&
      matchesCourse &&
      matchesLesson &&
      matchesPart
    )
  })


  // ========================================
  // Sorting
  // ========================================

  const sortedWords = [...filteredWords].sort(
    (a, b) => {
      let comparison: number

      if (sortField === 'createdAt') {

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

        if (comparison === 0) {
          comparison = a.japanese.localeCompare(
            b.japanese,
            'ja'
          )
        }

      } else if (sortField === 'course') {

        // Sort courses in curriculum order:
        // Japanese I, II, III, IV, V, VI.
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
  // Event handlers
  // ========================================

  const hasFilters = Boolean(
    search ||
    locationFilter.course ||
    locationFilter.lessons.length > 0 ||
    partFilter
  )

  function clearFilters() {
    setSearch('')
    setPartFilter('')

    setLocationFilter({
      course: '',
      lessons: []
    })
  }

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

  function handleDelete(word: VocabularyWord) {
    const confirmed = window.confirm(
      `Delete "${word.japanese}" (${word.meaning})?\n\n` +
      'Both flashcards and their study history ' +
      'will also be permanently deleted.'
    )

    if (confirmed) {
      onDelete(word.id)
    }
  }


  // ========================================
  // Render library
  // ========================================

  return (
    <section className="vocab-library">

      {/* Library header */}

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


      {/* Course and lesson filters */}

      <div className="vocab-location-filters">

        <CourseSelector
          mode="filter"
          value={locationFilter}
          onChange={setLocationFilter}
        />

      </div>


      {/* Search and additional filters */}

      <div className="vocab-toolbar">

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


      {/* Vocabulary table */}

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

                  {/* Part of speech */}

                  <td>
                    <span className="vocab-pos-tag">
                      {word.partOfSpeech}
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

                  {/* Edit and delete actions */}

                  <td>

                    <div className="vocab-row-actions">

                      <button
                        type="button"
                        className="icon-button"
                        title="Edit word"
                        aria-label={`Edit ${word.japanese}`}
                        onClick={() =>
                          setForm({
                            mode: 'edit',
                            word
                          })
                        }
                      >
                        <Pencil size={16} />
                      </button>

                      <button
                        type="button"
                        className="icon-button danger-button"
                        title="Delete word"
                        aria-label={`Delete ${word.japanese}`}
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


        {/* Empty states */}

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


        {/* Table footer */}

        <div className="vocab-table-footer">

          Showing {sortedWords.length} of {words.length}
          {' '}
          {words.length === 1 ? 'word' : 'words'}

        </div>

      </div>


      {/* Add/Edit Word modal */}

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
