
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { X } from 'lucide-react'

import type {
  VocabularyInput,
  VocabularyWord
} from '../../types/vocab'

import { isValidCourseLesson } from '../../data/courses'

import CourseSelector from './CourseSelector'
import FuriganaText from './FuriganaText'

import {
  parseFurigana,
  getPlainReading
} from '../../utils/furigana'

interface VocabFormProps {
  word?: VocabularyWord
  words: VocabularyWord[]
  onSave: (input: VocabularyInput) => boolean
  onClose: () => void
}

const partsOfSpeech = [
  'Noun',
  'Godan verb',
  'Ichidan verb',
  'Irregular verb',
  'い-adjective',
  'な-adjective',
  'Adverb',
  'Particle',
  'Pronoun',
  'Conjunction',
  'Interjection',
  'Prefix',
  'Suffix',
  'Counter',
  'Expression',
  'Other'
]

const emptyInput: VocabularyInput = {
  japanese: '',
  furigana: '',
  meaning: '',
  partOfSpeech: '',
  course: '',
  lesson: ''
}

function normalize(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

function VocabForm({
  word,
  words,
  onSave,
  onClose
}: VocabFormProps) {

  const dialogRef = useRef<HTMLDialogElement>(null)

  // Initialize the form.
  const [input, setInput] = useState<VocabularyInput>(
    word
      ? {
          japanese: word.japanese,
          furigana: word.furigana,
          meaning: word.meaning,
          partOfSpeech: word.partOfSpeech,
          course: word.course,
          lesson: word.lesson
        }
      : { ...emptyInput }
  )

  const [error, setError] = useState('')

  // Validate furigana for the live preview.
  const validFurigana = parseFurigana(
    input.japanese,
    input.furigana
  )

  // Open the native modal.
  useEffect(() => {
    const dialog = dialogRef.current

    dialog?.showModal()

    return () => {
      dialog?.close()
    }
  }, [])

  // Update an individual vocabulary field.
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

  // Validate and save the vocabulary entry.
  function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()

    const cleaned: VocabularyInput = {
      japanese: input.japanese.trim(),
      furigana: input.furigana.trim(),
      meaning: input.meaning.trim(),
      partOfSpeech: input.partOfSpeech.trim(),
      course: input.course.trim(),
      lesson: input.lesson.trim()
    }

    // Ensure all required fields are completed.
    if (
      Object.values(cleaned).some(value => !value)
    ) {
      setError('Please complete all required fields.')
      return
    }

    // Validate the selected course and lesson.
    if (
      !isValidCourseLesson(
        cleaned.course,
        cleaned.lesson
      )
    ) {
      setError(
        'Please select a valid lesson for the selected course.'
      )

      return
    }

    // Validate bracket-based furigana notation.
    if (
      !parseFurigana(
        cleaned.japanese,
        cleaned.furigana
      )
    ) {
      setError(
        'Invalid furigana notation. ' +
        'Place kanji readings inside brackets, ' +
        'such as [たの]しむ.'
      )

      return
    }

    // Check for duplicate vocabulary.
    const duplicate = words.some(existing =>
      existing.id !== word?.id &&

      normalize(existing.japanese) ===
        normalize(cleaned.japanese) &&

      normalize(
        getPlainReading(existing.furigana)
      ) ===
        normalize(
          getPlainReading(cleaned.furigana)
        ) &&

      normalize(existing.meaning) ===
        normalize(cleaned.meaning)
    )

    if (duplicate) {
      setError(
        'This vocabulary word already exists ' +
        'in your library.'
      )

      return
    }

    // Close the modal only if saving succeeds.
    if (onSave(cleaned)) {
      onClose()
    } else {
      setError(
        'Unable to save vocabulary. Please try again.'
      )
    }
  }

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

      {/* Modal header */}

      <div className="vocab-modal-header">
        <div>
          <h2 id="vocab-form-title">
            {word
              ? 'Edit vocabulary'
              : 'Add vocabulary'}
          </h2>

          <p>
            {word
              ? 'Update your vocabulary information.'
              : 'Add a new word to your vocabulary library.'}
          </p>
        </div>

        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          aria-label="Close form"
        >
          <X size={20} />
        </button>
      </div>

      <form onSubmit={handleSubmit}>

        <div className="vocab-form-grid">

          {/* Japanese spelling */}

          <label className="form-field">
            <span>Japanese *</span>

            <input
              lang="ja"
              value={input.japanese}
              placeholder="楽しむ"
              onChange={event =>
                updateField(
                  'japanese',
                  event.target.value
                )
              }
              required
              autoFocus
            />
          </label>

          {/* Bracket-based furigana */}

          <label className="form-field">
            <span>Furigana *</span>

            <input
              lang="ja"
              value={input.furigana}
              placeholder="[たの]しむ"
              onChange={event =>
                updateField(
                  'furigana',
                  event.target.value
                )
              }
              required
            />

            <small className="form-hint">
              Place kanji readings inside brackets.
            </small>
          </label>

          {/* Live furigana preview */}

          {input.japanese && input.furigana && (
            <div className="furigana-preview full-width">

              <span className="form-hint">
                Furigana preview
              </span>

              {validFurigana ? (
                <div className="furigana-preview-word">
                  <FuriganaText
                    japanese={input.japanese}
                    furigana={input.furigana}
                  />
                </div>
              ) : (
                <span className="form-hint">
                  Enter valid furigana notation.
                </span>
              )}

            </div>
          )}

          {/* English meaning */}

          <label className="form-field full-width">
            <span>English meaning *</span>

            <textarea
              value={input.meaning}
              placeholder="To enjoy"
              rows={2}
              onChange={event =>
                updateField(
                  'meaning',
                  event.target.value
                )
              }
              required
            />
          </label>

          {/* Part of speech */}

          <label className="form-field full-width">
            <span>Part of speech *</span>

            <select
              value={input.partOfSpeech}
              onChange={event =>
                updateField(
                  'partOfSpeech',
                  event.target.value
                )
              }
              required
            >
              <option value="">
                Select part of speech
              </option>

              {input.partOfSpeech &&
                !partsOfSpeech.includes(
                  input.partOfSpeech
                ) && (
                  <option value={input.partOfSpeech}>
                    {input.partOfSpeech}
                  </option>
                )}

              {partsOfSpeech.map(part => (
                <option key={part} value={part}>
                  {part}
                </option>
              ))}
            </select>
          </label>

          {/* Course and lesson selection */}

          <div className="form-field full-width">

            <span>Course location *</span>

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
                  lesson: selection.lessons[0] ?? ''
                }))

                setError('')
              }}
            />

          </div>

        </div>

        {/* Validation and storage errors */}

        {error && (
          <p className="vocab-error" role="alert">
            {error}
          </p>
        )}

        {/* Modal footer */}

        <div className="vocab-modal-footer">

          <p>
            {word
              ? 'Existing flashcard progress will be preserved.'
              : 'Two flashcards will be generated automatically.'}
          </p>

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
              {word ? 'Save changes' : 'Add word'}
            </button>

          </div>

        </div>

      </form>

    </dialog>
  )
}

export default VocabForm
