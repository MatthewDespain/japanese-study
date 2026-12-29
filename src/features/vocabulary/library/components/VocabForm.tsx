
import {
  useEffect,
  useRef,
  useState
} from 'react'

import type { FormEvent } from 'react'

import { X } from 'lucide-react'
import NotesEditor from '../../../../shared/library/notes/NotesEditor'

import type {
  VocabularyInput,
  VocabularyWord
} from '../../types/vocab'

import type { FolderNode } from '../../../../shared/folders/types'

import type {
  VocabularyFolderAssignment
} from '../../folders/types/folderAssignment'

import {
  normalizePartsOfSpeech,
  parsePartsOfSpeech,
  formatPartsOfSpeech
} from '../../data/partsOfSpeech'

import {
  parseFurigana,
  getPlainReading
} from '../../../../shared/japanese/furigana'

import {
  normalizeAssignment,
  applyFolderAssignment
} from '../../folders/utils/folderAssignmentUtils'

import FuriganaText from '../../../../shared/japanese/FuriganaText'

import PartOfSpeechPicker from './PartOfSpeechPicker'

import VocabularyFolderPicker from
  '../../folders/components/VocabularyFolderPicker'


// ========================================
// Component properties
// ========================================

interface VocabFormProps {

  word?: VocabularyWord

  words: VocabularyWord[]

  nodes: FolderNode[]

  initialAssignment: VocabularyFolderAssignment

  onSave: (
    input: VocabularyInput,
    assignment: VocabularyFolderAssignment
  ) => string | null | Promise<string | null>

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

export default function VocabForm({

  word,
  words,
  nodes,
  initialAssignment,
  onSave,
  onClose

}: VocabFormProps) {


  const saving = useRef(false)
  const dialogRef =
    useRef<HTMLDialogElement>(null)

  const isEditing = Boolean(word)


  // ========================================
  // Vocabulary form state
  // ========================================

  const [input, setInput] =
    useState<VocabularyInput>(() => {

      if (word) {

        return {

          japanese: word.japanese,

          furigana: word.furigana,

          meaning: word.meaning,
          notes: word.notes ?? '',

          partOfSpeech:
            normalizePartsOfSpeech(
              word.partOfSpeech
            ),

          course: word.course,

          lesson: word.lesson

        }
      }

      return { ...emptyInput }

    })


  // ========================================
  // Folder assignment state
  // ========================================

  const [assignment, setAssignment] =
    useState<VocabularyFolderAssignment>(() =>

      normalizeAssignment(
        initialAssignment,
        nodes
      )

    )


  // ========================================
  // Validation state
  // ========================================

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
  // Update individual vocabulary fields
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
  // Form submission
  // ========================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {

    event.preventDefault()
    if (saving.current) return

    setError('')


    // ========================================
    // Clean vocabulary input
    // ========================================

    const cleaned: VocabularyInput = {

      japanese:
        input.japanese.trim(),

      furigana:
        input.furigana.trim(),

      meaning:
        input.meaning.trim(),

      notes: input.notes?.trim() ? input.notes : '',

      partOfSpeech:
        normalizePartsOfSpeech(
          input.partOfSpeech
        ),

      course: '',

      lesson: ''

    }


    // ========================================
    // Required-field validation
    // ========================================

    // Only Japanese and English meaning
    // are required.

    if (

      !cleaned.japanese ||

      !cleaned.meaning

    ) {

      setError(
        'Japanese and English meaning are required.'
      )

      return

    }


    // ========================================
    // Optional Furigana validation
    // ========================================

    // Validate Furigana only when the user
    // has provided a reading.

    if (

      cleaned.furigana &&

      !parseFurigana(
        cleaned.japanese,
        cleaned.furigana
      )

    ) {

      setError(

        'The furigana does not match the Japanese word. ' +

        'Use one bracket per kanji ([よ][いん]) or one for a whole kanji group ([きょう]), such as [たの]しむ.'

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


      // Compare Japanese words.

      const sameJapanese =

        normalize(existing.japanese) ===

        normalize(cleaned.japanese)


      // Compare English meanings.

      const sameMeaning =

        normalize(existing.meaning) ===

        normalize(cleaned.meaning)


      // Compare optional readings.

      const existingReading = normalize(
        getPlainReading(existing.furigana)
      )

      const newReading = normalize(
        getPlainReading(cleaned.furigana)
      )


      // If either reading is missing, matching
      // Japanese and English meanings are
      // considered duplicates.

      const sameReading =

        !existingReading ||

        !newReading ||

        existingReading === newReading


      return (

        sameJapanese &&

        sameReading &&

        sameMeaning

      )

    })


    if (duplicate) {

      setError(

        'This vocabulary entry already exists. ' +

        'You can organize the existing word into ' +

        'additional folders instead.'

      )

      return

    }


    // ========================================
    // Validate folder assignments
    // ========================================

    const validAssignment =
      normalizeAssignment(
        assignment,
        nodes
      )


    // ========================================
    // Derive academic metadata
    // ========================================

    // Academic metadata remains internal.
    // No USF assignment is required.

    const finalInput =
      applyFolderAssignment(

        cleaned,

        validAssignment,

        nodes

      )


    // ========================================
    // Save vocabulary and folder assignments
    // ========================================

    saving.current = true
    try {
      const saveError = await onSave(finalInput, validAssignment)
      if (saveError === null) onClose()
      else setError(saveError)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to confirm vocabulary save.')
    } finally { saving.current = false } 

  }


  // ========================================
  // Render vocabulary form
  // ========================================

  return (

    <dialog

      ref={dialogRef}

      className="study-dialog"

      aria-labelledby="vocab-form-title"

      onCancel={event => {

        event.preventDefault()

        if (!saving.current) onClose()

      }}

    >


      {/* ========================================
          Modal header
          ======================================== */}

      <div className="study-dialog-header">

        <div>

          <h2 id="vocab-form-title">

            {isEditing

              ? 'Edit vocabulary'

              : 'Add vocabulary'}

          </h2>

        </div>


        <button

          type="button"

          className="icon-button"

          aria-label="Close vocabulary form"

          onClick={() => { if (!saving.current) onClose() }}

        >

          <X size={20} />

        </button>

      </div>


      {/* ========================================
          Vocabulary form
          ======================================== */}

      <form onSubmit={handleSubmit}>

        {error && <div className="error-notice vocab-form-error" role="alert">{error}</div>}

        <div className="vocab-form-grid">


          <section className="vocab-entry-details" aria-labelledby="vocab-entry-details-title">
            <div className="vocab-entry-heading">
              <div className="vocabulary-assignment-header">
                <span id="vocab-entry-details-title" className="vocabulary-assignment-title" role="heading" aria-level={3}>
                  Vocabulary details
                </span>
              </div>

              <small className="folder-dialog-hint">
                Enter the Japanese word, its reading, English meaning, and part(s) of speech.
              </small>
              
            </div>
            <div className="vocab-entry-fields">
              {/* ========================================
                  Japanese word — Required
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
                  Furigana — Optional
                  ======================================== */}

              <label className="form-field">

                <span>

                  Furigana

                </span>

                <input

                  type="text"

                  lang="ja"

                  className="japanese"

                  placeholder="[たの]しむ"

                  value={input.furigana}

                  onChange={event =>

                    updateField(

                      'furigana',

                      event.target.value

                    )

                  }

                />

              </label>


              {/* ========================================
                  Live Furigana preview
                  ======================================== */}

              <div className="furigana-preview">

                <small className="form-hint">

                  Furigana preview

                </small>


                {!input.japanese.trim() ? (

                  <span className="form-hint">

                    Enter a Japanese word to preview.

                  </span>

                ) : !input.furigana.trim() ||
                    validFurigana ? (

                  <div className="furigana-preview-word">

                    <FuriganaText

                      japanese={
                        input.japanese.trim()
                      }

                      furigana={
                        input.furigana.trim()
                      }

                    />

                  </div>

                ) : (

                  <span className="form-hint">

                    Check your furigana formatting.

                  </span>

                )}

              </div>


              {/* ========================================
                  English meaning — Required
                  ======================================== */}

              <label className="form-field full-width">

                <span>

                  English meaning *

                </span>

                <input

                  type="text"

                  placeholder="To enjoy"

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


              <NotesEditor value={input.notes ?? ''} onChange={value=>updateField('notes',value)} />

              {/* ========================================
                  Part of speech — Optional
                  Multiple selections supported
                  ======================================== */}

              <div className="form-field full-width">

                <span>

                  Part of speech

                </span>

                <PartOfSpeechPicker

                  value={

                    parsePartsOfSpeech(
                      input.partOfSpeech
                    )

                  }

                  onChange={parts =>

                    updateField(

                      'partOfSpeech',

                      formatPartsOfSpeech(parts)

                    )

                  }

                  placeholder="Select parts of speech"

                  label="Part of speech"

                />

              </div>
            </div>
          </section>

          {/* ========================================
              Unified folder assignments
              ======================================== */}

          <div className="vocab-folder-assignment-field">

            <VocabularyFolderPicker

              nodes={nodes}

              value={assignment}

              onChange={nextAssignment => {

                setAssignment(nextAssignment)

                setError('')

              }}

            />

          </div>


        </div>


        {/* ========================================
            Modal footer
            ======================================== */}

        <div className="study-dialog-footer">


          {/* Flashcard notification */}

          <small className="vocab-footer-note">

            {isEditing

              ? 'Existing flashcard progress and review history will be preserved.'

              : 'Two flashcards will be generated automatically.'}

          </small>


          {/* Form actions */}

          <div className="study-dialog-actions">

            <button

              type="button"

              className="secondary-button"

              onClick={() => { if (!saving.current) onClose() }}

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
