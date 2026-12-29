
import {
  useEffect,
  useRef,
  useState
} from 'react'

import type { FormEvent } from 'react'

import { X } from 'lucide-react'
import NotesEditor from '../../../../shared/library/notes/NotesEditor'
import EntryDiscardDialog from '../../../../shared/library/components/EntryDiscardDialog'
import { useEntryDiscard } from '../../../../shared/library/useEntryDiscard'
import { formatVocabularyJapaneseInput, parseVocabularyJapaneseInput } from '../utils/vocabularyJapaneseInput'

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

          japanese: formatVocabularyJapaneseInput(word),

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


  // Convert the inline editor to existing storage fields for the preview and save.
  const japaneseFields = parseVocabularyJapaneseInput(input.japanese, word)
  const discard = useEntryDiscard(input, [
    ...(assignment.academicFolderId ? [assignment.academicFolderId] : []),
    ...assignment.customFolderIds
  ], onClose, () => saving.current)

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
    if (saving.current || discard.open) return

    setError('')


    // ========================================
    // Clean vocabulary input
    // ========================================

    if (!japaneseFields) {
      setError('Check your furigana formatting. Use 楽[たの]しむ, 余[よ]韻[いん], or 今日[きょう]. Annotate all kanji if supplying a reading.')
      return
    }

    const cleaned: VocabularyInput = {
      ...japaneseFields,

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
    <>
    <dialog

      ref={dialogRef}

      className="study-dialog"

      aria-labelledby="vocab-form-title"

      onKeyDownCapture={event => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) discard.requestClose()
      }}
      onCancel={event => {
        event.preventDefault()
        event.stopPropagation()
        discard.requestClose()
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

              : 'Add vocab'}

          </h2>

        </div>


        <button

          type="button"

          className="icon-button"

          aria-label="Close vocabulary form"

          onClick={discard.requestClose}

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
                Enter Japanese (with optional bracketed furigana), English meaning, and part(s) of speech.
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

                  placeholder="楽[たの]しむ"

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

                ) : japaneseFields ? (

                  <div className="furigana-preview-word">

                    <FuriganaText

                      japanese={
                        japaneseFields.japanese
                      }

                      furigana={
                        japaneseFields.furigana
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

              onClick={discard.requestClose}

            >

              Cancel

            </button>


            <button

              type="submit"

              className="primary-button"

            >

              {isEditing

                ? 'Save changes'

                : 'Add vocab'}

            </button>

          </div>

        </div>

      </form>

    </dialog>
    {discard.open && <EntryDiscardDialog editing={isEditing} onKeepEditing={discard.keepEditing} onDiscard={discard.discard}/>}
    </>

  )

}
