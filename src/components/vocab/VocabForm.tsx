
import {
  useEffect,
  useRef,
  useState
} from 'react'

import type { FormEvent } from 'react'

import { X } from 'lucide-react'

import type {
  VocabularyInput,
  VocabularyWord
} from '../../types/vocab'

import {
  isValidCourseLesson
} from '../../data/courses'

import {
  PARTS_OF_SPEECH,
  normalizePartOfSpeech
} from '../../data/partsOfSpeech'

import {
  parseFurigana,
  getPlainReading
} from '../../utils/furigana'

import CourseSelector from './CourseSelector'
import FuriganaText from './FuriganaText'


// ========================================
// Component types
// ========================================

interface VocabFormProps {
  word?: VocabularyWord

  words: VocabularyWord[]

  onSave: (
    input: VocabularyInput
  ) => boolean

  onClose: () => void
}


// ========================================
// Default form values
// ========================================

const emptyInput: VocabularyInput = {
  japanese: '',
  furigana: '',
  meaning: '',
  partOfSpeech: '',
  course: '',
  lesson: ''
}


// ========================================
// Text normalization
// ========================================

function normalize(value: string): string {

  return value
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}


// ========================================
// Vocabulary form component
// ========================================

function VocabForm({
  word,
  words,
  onSave,
  onClose
}: VocabFormProps) {

  const dialogRef =
    useRef<HTMLDialogElement>(null)

  const isEditing = Boolean(word)


  // ========================================
  // Form state
  // ========================================

  const [input, setInput] =
    useState<VocabularyInput>(() => {

      if (word) {

        return {
          japanese: word.japanese,
          furigana: word.furigana,
          meaning: word.meaning,

          partOfSpeech:
            normalizePartOfSpeech(
              word.partOfSpeech
            ),

          course: word.course,
          lesson: word.lesson
        }
      }

      return { ...emptyInput }
    })

  const [error, setError] =
    useState('')


  // ========================================
  // Furigana validation
  // ========================================

  const validFurigana = Boolean(
    input.japanese.trim() &&
    input.furigana.trim() &&

    parseFurigana(
      input.japanese.trim(),
      input.furigana.trim()
    )
  )


  // ========================================
  // Academic assignment state
  // ========================================

  const hasAcademicLocation = Boolean(
    input.course || input.lesson
  )

  const validAcademicLocation =
    isValidCourseLesson(
      input.course,
      input.lesson
    )


  // ========================================
  // Dialog lifecycle
  // ========================================

  useEffect(() => {

    const dialog = dialogRef.current

    if (dialog && !dialog.open) {
      dialog.showModal()
    }

    return () => {

      if (dialog?.open) {
        dialog.close()
      }
    }

  }, [])


  // ========================================
  // Update individual form fields
  // ========================================

  function updateField(
    field: keyof VocabularyInput,
    value: string
  ) {

    setInput(previous => ({
      ...previous,
      [field]: value
    }))

    setError('')
  }


  // ========================================
  // Clear academic assignment
  // ========================================

  function clearAcademicLocation() {

    setInput(previous => ({
      ...previous,
      course: '',
      lesson: ''
    }))

    setError('')
  }


  // ========================================
  // Form submission
  // ========================================

  function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {

    event.preventDefault()

    setError('')


    // Remove unnecessary whitespace.

    const cleaned: VocabularyInput = {
      japanese: input.japanese.trim(),
      furigana: input.furigana.trim(),
      meaning: input.meaning.trim(),
      partOfSpeech: input.partOfSpeech.trim(),
      course: input.course.trim(),
      lesson: input.lesson.trim()
    }


    // ========================================
    // Required-field validation
    // ========================================

    // Course and lesson are now optional.

    if (
      !cleaned.japanese ||
      !cleaned.furigana ||
      !cleaned.meaning ||
      !cleaned.partOfSpeech
    ) {

      setError(
        'Please complete all required fields.'
      )

      return
    }


    // ========================================
    // Academic assignment validation
    // ========================================

    const hasAcademicAssignment = Boolean(
      cleaned.course || cleaned.lesson
    )

    if (
      hasAcademicAssignment &&

      !isValidCourseLesson(
        cleaned.course,
        cleaned.lesson
      )
    ) {

      setError(
        'Select a valid course and lesson, ' +
        'or clear the academic location.'
      )

      return
    }


    // ========================================
    // Furigana validation
    // ========================================

    const parsedFurigana = parseFurigana(
      cleaned.japanese,
      cleaned.furigana
    )

    if (!parsedFurigana) {

      setError(
        'The furigana does not match the ' +
        'Japanese word. Use brackets around ' +
        'kanji readings, such as [たの]しむ.'
      )

      return
    }


    // ========================================
    // Duplicate vocabulary detection
    // ========================================

    const duplicate = words.some(existing => {

      // Exclude the word currently being edited.

      if (existing.id === word?.id) {
        return false
      }

      const sameJapanese =
        normalize(existing.japanese) ===
        normalize(cleaned.japanese)

      const sameReading =
        normalize(
          getPlainReading(existing.furigana)
        ) ===
        normalize(
          getPlainReading(cleaned.furigana)
        )

      const sameMeaning =
        normalize(existing.meaning) ===
        normalize(cleaned.meaning)

      return (
        sameJapanese &&
        sameReading &&
        sameMeaning
      )
    })

    if (duplicate) {

      setError(
        'This vocabulary entry already exists. ' +
        'You can organize the existing word ' +
        'into additional folders instead.'
      )

      return
    }


    // ========================================
    // Save vocabulary
    // ========================================

    const saved = onSave(cleaned)

    if (saved) {

      onClose()

    } else {

      setError(
        'Unable to save vocabulary. ' +
        'Please try again.'
      )
    }
  }


  // ========================================
  // Render vocabulary form
  // ========================================

  return (

    <dialog
      ref={dialogRef}
      className="vocab-modal"
      aria-labelledby="vocab-form-title"

      onCancel={event => {

        event.preventDefault()

        onClose()
      }}
    >


      {/* ========================================
          Modal header
          ======================================== */}

      <div className="vocab-modal-header">

        <div>

          <h2 id="vocab-form-title">

            {isEditing
              ? 'Edit vocabulary'
              : 'Add vocabulary'}

          </h2>

          <p>

            {isEditing
              ? 'Update this vocabulary entry.'
              : 'Add a new word to your study library.'}

          </p>

        </div>

        <button
          type="button"
          className="icon-button"
          aria-label="Close vocabulary form"
          onClick={onClose}
        >
          <X size={20} />
        </button>

      </div>


      {/* ========================================
          Vocabulary form
          ======================================== */}

      <form onSubmit={handleSubmit}>

        <div className="vocab-form-grid">


          {/* ========================================
              Japanese word
              ======================================== */}

          <label className="form-field">

            <span>
              Japanese *
            </span>

            <input
              type="text"
              lang="ja"
              className="japanese"
              placeholder="楽しむ"
              value={input.japanese}
              autoFocus
              required

              onChange={event =>
                updateField(
                  'japanese',
                  event.target.value
                )
              }
            />

          </label>


          {/* ========================================
              Furigana
              ======================================== */}

          <label className="form-field">

            <span>
              Furigana *
            </span>

            <input
              type="text"
              lang="ja"
              className="japanese"
              placeholder="[たの]しむ"
              value={input.furigana}
              required

              onChange={event =>
                updateField(
                  'furigana',
                  event.target.value
                )
              }
            />

            <small className="form-hint">

              Place kanji readings inside brackets.

            </small>

          </label>


          {/* ========================================
              Live furigana preview
              ======================================== */}

          <div className="furigana-preview">

            <small className="form-hint">
              Furigana preview
            </small>

            {validFurigana ? (

              <div className="furigana-preview-word">

                <FuriganaText
                  japanese={input.japanese.trim()}
                  furigana={input.furigana.trim()}
                />

              </div>

            ) : (

              <span className="form-hint">

                {input.japanese && input.furigana

                  ? 'Check your furigana formatting.'

                  : 'Enter Japanese and furigana to preview.'}

              </span>

            )}

          </div>


          {/* ========================================
              English meaning
              ======================================== */}

          <label className="form-field full-width">

            <span>
              English meaning *
            </span>

            <textarea
              placeholder="To enjoy"
              rows={3}
              value={input.meaning}
              required

              onChange={event =>
                updateField(
                  'meaning',
                  event.target.value
                )
              }
            />

          </label>


          {/* ========================================
              Part of speech
              ======================================== */}

          <label className="form-field full-width">

            <span>
              Part of speech *
            </span>

            <select
              value={input.partOfSpeech}
              required

              onChange={event =>
                updateField(
                  'partOfSpeech',
                  event.target.value
                )
              }
            >

              <option value="">
                Select part of speech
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

          </label>


          {/* ========================================
              Optional academic location
              ======================================== */}

          <div className="form-field full-width">

            <span>
              Academic location (optional)
            </span>

            <small className="form-hint">

              Assign this word to a USF Modern Japanese
              course and lesson, or leave the academic
              location empty.

            </small>


            {/* Course and lesson selection */}

            <CourseSelector
              mode="form"

              value={{
                course: input.course,

                lessons: input.lesson
                  ? [input.lesson]
                  : []
              }}

              onChange={selection => {

                setInput(previous => ({
                  ...previous,

                  course: selection.course,

                  lesson:
                    selection.lessons[0] ?? ''
                }))

                setError('')
              }}
            />


            {/* Clear academic location */}

            {hasAcademicLocation && (

              <button
                type="button"
                className="secondary-button"
                onClick={clearAcademicLocation}
              >
                Clear academic location
              </button>

            )}


            {/* ========================================
                Default vocabulary destination
                ======================================== */}

            {!hasAcademicLocation && (

              <div className="vocab-default-location">

                <span>

                  {isEditing
                    ? 'No academic location selected'
                    : 'Default destination: Custom Content'}

                </span>

                <small>

                  {isEditing

                    ? 'Existing custom folder memberships ' +
                      'will be preserved. Words without any ' +
                      'folder assignments belong to Custom Content.'

                    : 'This word will be placed directly ' +
                      'inside Custom Content. You can organize ' +
                      'it into additional folders later.'}

                </small>

              </div>

            )}


            {/* ========================================
                Selected academic destination
                ======================================== */}

            {validAcademicLocation && (

              <div className="vocab-default-location">

                <span>
                  Academic destination
                </span>

                <small>

                  USF Modern Japanese /{' '}
                  {input.course} /{' '}
                  {input.lesson}

                </small>

              </div>

            )}


            {/* ========================================
                Incomplete academic assignment
                ======================================== */}

            {hasAcademicLocation &&
             !validAcademicLocation && (

              <small className="form-hint">

                Select a valid lesson or clear the
                academic location.

              </small>

            )}

          </div>


          {/* ========================================
              Validation errors
              ======================================== */}

          {error && (

            <div
              className="vocab-error full-width"
              role="alert"
            >

              {error}

            </div>

          )}

        </div>


        {/* ========================================
            Modal footer
            ======================================== */}

        <div className="vocab-modal-footer">

          <small className="form-hint">

            {isEditing

              ? 'Existing flashcard progress and review ' +
                'history will be preserved.'

              : 'Two flashcards will be generated ' +
                'automatically for this word.'}

          </small>


          <div className="vocab-form-actions">

            <button
              type="button"
              className="secondary-button"
              onClick={onClose}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="primary-button"
            >

              {isEditing
                ? 'Save changes'
                : 'Add word'}

            </button>

          </div>

        </div>

      </form>

    </dialog>

  )
}

export default VocabForm
