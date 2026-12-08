
import {
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'

import {
  X,
  Check,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Download
} from 'lucide-react'

import type {
  VocabularyWord
} from '../../../types/vocab'

import type {
  FolderNode
} from '../../../types/folder'

import type {
  VocabularyFolderAssignment
} from '../../../types/folderAssignment'

import {
  createEmptyAssignment
} from '../../../types/folderAssignment'

import type {
  ImportParseOptions,
  ParsedImportDocument,
  ImportColumnMapping,
  ImportValidationResult,
  BulkImportResult,
  BulkImportSummary
} from '../../../types/vocabImport'

import {
  createEmptyColumnMapping
} from '../../../types/vocabImport'

import {
  parseImportText,
  suggestColumnMapping,
  validateColumnMapping,
  validateImport,
  getImportableVocabulary
} from '../../../utils/vocabImport'

import {
  normalizeAssignment
} from '../../../utils/folderAssignmentUtils'

import VocabularyFolderPicker from '../folders/VocabularyFolderPicker'

import ImportSourceStep from './ImportSourceStep'
import ImportMappingStep from './ImportMappingStep'
import ImportPreviewStep from './ImportPreviewStep'

import '../../../styles/vocabImport.css'


// ========================================
// Component properties
// ========================================

interface VocabImportDialogProps {

  words: VocabularyWord[]

  nodes: FolderNode[]

  initialAssignment?: VocabularyFolderAssignment

  onImport: (
    result: ImportValidationResult,
    assignment: VocabularyFolderAssignment
  ) => BulkImportResult

  onClose: () => void

}


// ========================================
// Wizard configuration
// ========================================

type ImportStep = 0 | 1 | 2 | 3

const STEPS = [
  'Source',
  'Mapping',
  'Preview',
  'Folders'
] as const


// ========================================
// Vocabulary import dialog
// ========================================

export default function VocabImportDialog({
  words,
  nodes,
  initialAssignment,
  onImport,
  onClose
}: VocabImportDialogProps) {

  const dialogRef = useRef<HTMLDialogElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)

  // ========================================
  // Wizard state
  // ========================================

  const [step, setStep] =
    useState<ImportStep>(0)

  const [error, setError] =
    useState('')


  // ========================================
  // Import operation state
  // ========================================

  const [completedImport, setCompletedImport] =
    useState<BulkImportSummary | null>(null)

  const [importBlocked, setImportBlocked] =
    useState(false)

  const importLockRef = useRef(false)


  // ========================================
  // Source state
  // ========================================

  const [text, setText] =
    useState('')

  const [options, setOptions] =
    useState<ImportParseOptions>({
      delimiter: 'auto',
      hasHeader: 'auto'
    })


  // ========================================
  // Parsed document and column mapping
  // ========================================

  const [document, setDocument] =
    useState<ParsedImportDocument | null>(null)

  const [mapping, setMapping] =
    useState<ImportColumnMapping>(
      createEmptyColumnMapping
    )


  // ========================================
  // Folder assignments
  // ========================================

  const [assignment, setAssignment] =
    useState<VocabularyFolderAssignment>(() =>
      normalizeAssignment(
        initialAssignment ?? createEmptyAssignment(),
        nodes
      )
    )


  // ========================================
  // Derived column mapping errors
  // ========================================

  const mappingErrors = useMemo(() => {

    if (!document) {
      return []
    }

    return validateColumnMapping(
      mapping,
      document.columnCount
    )

  }, [document, mapping])


  // ========================================
  // Derived validation results
  // ========================================

  const validationResult = useMemo(() => {

    if (
      !document ||
      mappingErrors.length > 0 ||
      completedImport
    ) {
      return null
    }

    return validateImport(
      document,
      mapping,
      words
    )

  }, [
    document,
    mapping,
    mappingErrors,
    words,
    completedImport
  ])


  // ========================================
  // Extract importable vocabulary
  // ========================================

  const importableWords = useMemo(() => {

    return validationResult

      ? getImportableVocabulary(
          validationResult
        )

      : []

  }, [validationResult])


  // ========================================
  // Native dialog lifecycle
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
  // Reset scrolling when switching steps
  // or completing an import
  // ========================================

  useEffect(() => {

    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0
    }

  }, [step, completedImport])


  // ========================================
  // Update source text
  // ========================================

  function updateText(value: string) {

    setText(value)

    // Invalidate previous parsing results.

    setDocument(null)

    setMapping(
      createEmptyColumnMapping()
    )

    setStep(0)

    setError('')
  }


  // ========================================
  // Update parsing options
  // ========================================

  function updateOptions(
    value: ImportParseOptions
  ) {

    setOptions(value)

    // Invalidate previous parsing results.

    setDocument(null)

    setMapping(
      createEmptyColumnMapping()
    )

    setError('')
  }


  // ========================================
  // Move forward through the wizard
  // ========================================

  function handleNext() {

    if (
      importBlocked ||
      completedImport ||
      importLockRef.current
    ) {
      return
    }

    setError('')


    // ========================================
    // Source -> Mapping
    // ========================================

    if (step === 0) {

      try {

        // Preserve the existing document and
        // mapping when returning from later steps.

        if (document) {

          setStep(1)

          return
        }

        const parsed = parseImportText(
          text,
          options
        )

        if (parsed.rows.length === 0) {

          throw new Error(
            'The source contains no vocabulary rows.'
          )
        }

        setDocument(parsed)

        setMapping(
          suggestColumnMapping(parsed)
        )

        setStep(1)

      } catch (error) {

        setError(
          error instanceof Error

            ? error.message

            : 'Unable to parse the vocabulary source.'
        )

      }

      return
    }


    // ========================================
    // Mapping -> Preview
    // ========================================

    if (step === 1) {

      if (!document) {
        return
      }

      if (mappingErrors.length > 0) {

        setError(
          mappingErrors.join(' ')
        )

        return
      }

      setStep(2)

      return
    }


    // ========================================
    // Preview -> Folders
    // ========================================

    if (step === 2) {

      if (importableWords.length === 0) {

        setError(
          'There are no valid vocabulary rows to import.'
        )

        return
      }

      setStep(3)
    }

  }


  // ========================================
  // Move backward through the wizard
  // ========================================

  function handleBack() {

    if (
      importBlocked ||
      completedImport ||
      importLockRef.current
    ) {
      return
    }

    setError('')

    if (step === 3) {

      setStep(2)

    } else if (step === 2) {

      setStep(1)

    } else if (step === 1) {

      setStep(0)

    }

  }


  // ========================================
  // Execute bulk vocabulary import
  // ========================================

  function handleImport() {

    // Prevent repeated or invalid submissions.

    if (
      importLockRef.current ||
      completedImport ||
      importBlocked ||
      step !== 3 ||
      !document ||
      !validationResult
    ) {
      return
    }

    setError('')

    importLockRef.current = true

    let importSucceeded = false

    try {

      // ========================================
      // Revalidate against the current library
      // ========================================

      const freshResult = validateImport(
        document,
        mapping,
        words
      )

      const freshInputs =
        getImportableVocabulary(
          freshResult
        )


      // ========================================
      // Reject imports with no valid entries
      // ========================================

      if (freshInputs.length === 0) {

        setError(
          'There are no valid vocabulary entries to import.'
        )

        setStep(2)

        return
      }


      // ========================================
      // Detect changed validation results
      // ========================================

      if (
        JSON.stringify(freshResult.rows) !==
        JSON.stringify(validationResult.rows)
      ) {

        setError(
          'The vocabulary library has changed. ' +
          'Review the updated import preview before continuing.'
        )

        setStep(2)

        return
      }


      // ========================================
      // Execute storage operation
      // ========================================

      const result = onImport(
        freshResult,
        assignment
      )


      // ========================================
      // Handle unsuccessful imports
      // ========================================

      if (!result.success) {

        setError(result.error)

        // Prevent repeated writes after
        // an unsuccessful rollback.

        if (result.rollbackFailed) {

          setImportBlocked(true)

        }

        return
      }


      // ========================================
      // Preserve completed import results
      // ========================================

      importSucceeded = true

      setCompletedImport(
        result.summary
      )


    } catch (error) {

      // ========================================
      // Handle unexpected errors
      // ========================================

      setError(
        error instanceof Error

          ? error.message

          : 'An unexpected import error occurred.'
      )

      // An unexpected failure may have
      // interrupted a storage operation.

      setImportBlocked(true)


    } finally {

      // Release the submission lock only
      // if the import did not succeed.

      if (!importSucceeded) {

        importLockRef.current = false

      }

    }

  }


  // ========================================
  // Determine navigation availability
  // ========================================

  const canContinue =

    step === 0

      ? Boolean(text.trim())

      : step === 1

        ? Boolean(
            document &&
            mappingErrors.length === 0
          )

        : step === 2

          ? importableWords.length > 0

          : false


  // ========================================
  // Render import wizard
  // ========================================

  return (

    <dialog
      ref={dialogRef}
      className="vocab-import-dialog"
      aria-labelledby="vocab-import-title"

      onCancel={event => {

        event.preventDefault()

        onClose()

      }}
    >


      {/* ========================================
          Modal header
          ======================================== */}

      <div className="import-dialog-header">

        <div>

          <h2 id="vocab-import-title">

            {completedImport

              ? 'Import complete'

              : 'Import vocabulary'}

          </h2>

          <p>

            {completedImport

              ? 'Your vocabulary library has been updated.'

              : 'Add multiple vocabulary entries to your library.'}

          </p>

        </div>

        <button
          type="button"
          className="icon-button"
          aria-label="Close import dialog"
          onClick={onClose}
        >

          <X size={20} />

        </button>

      </div>


      {/* ========================================
          Wizard progress indicator
          ======================================== */}

      <nav
        className="import-stepper"
        aria-label="Import progress"
      >

        {STEPS.map((label, index) => (

          <div

            key={label}

            className={`import-stepper-item ${
              completedImport

                ? 'completed'

                : index === step

                  ? 'active'

                  : index < step

                    ? 'completed'

                    : ''
            }`}

            aria-current={
              !completedImport && index === step

                ? 'step'

                : undefined
            }

          >

            <div className="import-step-number">

              {completedImport || index < step

                ? <Check size={15} />

                : index + 1}

            </div>

            <span>
              {label}
            </span>

          </div>

        ))}

      </nav>


      {/* ========================================
          Scrollable wizard body
          ======================================== */}

      <div
        ref={bodyRef}
        className="import-dialog-body"
      >


        {/* ========================================
            Step 1 — Source
            ======================================== */}

        {!completedImport && step === 0 && (

          <ImportSourceStep

            text={text}

            onTextChange={updateText}

            options={options}

            onOptionsChange={updateOptions}

          />

        )}


        {/* ========================================
            Step 2 — Column mapping
            ======================================== */}

        {!completedImport && step === 1 && document && (

          <ImportMappingStep

            document={document}

            mapping={mapping}

            onChange={value => {

              setMapping(value)

              setError('')

            }}

          />

        )}


        {/* ========================================
            Step 3 — Validation preview
            ======================================== */}

        {!completedImport && step === 2 && validationResult && (

          <ImportPreviewStep

            result={validationResult}

          />

        )}


        {/* ========================================
            Step 4 — Folder assignments
            ======================================== */}

        {!completedImport && step === 3 && (

          <section className="import-step-content">

            <div className="import-step-heading">

              <h3>
                Choose folder assignments
              </h3>

              <p>
                All imported vocabulary will receive the same
                folder assignments.
              </p>

            </div>


            {/* Shared folder picker */}

            <VocabularyFolderPicker

              nodes={nodes}

              value={assignment}

              onChange={value => {

                if (importBlocked) {
                  return
                }

                setAssignment(value)

                setError('')

              }}

            />


            {/* Import information */}

            <div className="import-information">

              <strong>

                {importableWords.length.toLocaleString()} {
                  importableWords.length === 1
                    ? 'word'
                    : 'words'
                } ready to import

              </strong>

              <p>

                {(importableWords.length * 2).toLocaleString()}{' '}

                flashcards will be generated automatically.

              </p>

              {validationResult && (

                <p>

                  {validationResult.summary.duplicate.toLocaleString()}{' '}

                  duplicate entries and{' '}

                  {validationResult.summary.invalid.toLocaleString()}{' '}

                  invalid entries will be skipped.

                </p>

              )}

            </div>

          </section>

        )}


        {/* ========================================
            Import completion screen
            ======================================== */}

        {completedImport && (

          <section
            className="import-completion"
            aria-live="polite"
          >


            {/* Completion heading */}

            <div className="import-completion-heading">

              <div className="import-completion-icon">

                <CheckCircle2 size={34} />

              </div>

              <h3>
                Vocabulary successfully imported
              </h3>

              <p>
                Your new words and flashcards are ready to study.
              </p>

            </div>


            {/* Completion statistics */}

            <div className="import-completion-grid">


              {/* Imported vocabulary */}

              <div className="import-completion-card">

                <strong>

                  {completedImport.imported.toLocaleString()}

                </strong>

                <span>
                  Vocabulary imported
                </span>

              </div>


              {/* Generated flashcards */}

              <div className="import-completion-card">

                <strong>

                  {completedImport.flashcardsCreated.toLocaleString()}

                </strong>

                <span>
                  Flashcards created
                </span>

              </div>


              {/* Skipped duplicate entries */}

              <div className="import-completion-card skipped">

                <strong>

                  {completedImport.duplicatesSkipped.toLocaleString()}

                </strong>

                <span>
                  Duplicates skipped
                </span>

              </div>


              {/* Skipped invalid entries */}

              <div className="import-completion-card skipped">

                <strong>

                  {completedImport.invalidSkipped.toLocaleString()}

                </strong>

                <span>
                  Invalid rows skipped
                </span>

              </div>

            </div>


            {/* Completion information */}

            <div className="import-information">

              <strong>
                Your existing progress is preserved.
              </strong>

              <p>

                Imported vocabulary has been added to the selected
                folders. Existing words, flashcards, and review
                history have not been modified.

              </p>

            </div>

          </section>

        )}


        {/* ========================================
            Parsing and storage errors
            ======================================== */}

        {error && (

          <div
            className="vocab-error"
            role="alert"
          >

            {error}

          </div>

        )}


        {/* ========================================
            Import recovery notice
            ======================================== */}

        {importBlocked && (

          <div
            className="vocab-error"
            role="alert"
          >

            Importing has been disabled for this session because
            a storage operation could not be safely confirmed.
            Close the dialog and inspect your vocabulary and
            folder data before attempting another import.

          </div>

        )}

      </div>


      {/* ========================================
          Modal footer
          ======================================== */}

      <div className="import-dialog-footer">


        {/* ========================================
            Completed import footer
            ======================================== */}

        {completedImport ? (

          <>

            <div className="import-footer-left">

              <small>

                {completedImport.imported.toLocaleString()} {

                  completedImport.imported === 1

                    ? 'word'

                    : 'words'

                } imported

              </small>

            </div>

            <div className="import-footer-actions">

              <button
                type="button"
                className="primary-button"
                onClick={onClose}
              >

                <Check size={16} />

                Done

              </button>

            </div>

          </>

        ) : (


          /* ========================================
             Active wizard footer
             ======================================== */

          <>

            <div className="import-footer-left">

              <button
                type="button"
                className="secondary-button"
                onClick={onClose}
              >

                {importBlocked

                  ? 'Close'

                  : 'Cancel'}

              </button>

              <small>

                Step {step + 1} of {STEPS.length}

              </small>

            </div>


            <div className="import-footer-actions">


              {/* Back button */}

              {step > 0 && (

                <button
                  type="button"
                  className="secondary-button"
                  disabled={importBlocked}
                  onClick={handleBack}
                >

                  <ArrowLeft size={15} />

                  Back

                </button>

              )}


              {/* Continue button */}

              {step < 3 ? (

                <button

                  type="button"

                  className="primary-button"

                  disabled={
                    !canContinue ||
                    importBlocked
                  }

                  onClick={handleNext}

                >

                  Continue

                  <ArrowRight size={15} />

                </button>

              ) : (


                /* ========================================
                   Final import button
                   ======================================== */

                <button

                  type="button"

                  className="primary-button"

                  disabled={
                    importableWords.length === 0 ||
                    importBlocked
                  }

                  onClick={handleImport}

                >

                  <Download size={16} />

                  Import {importableWords.length.toLocaleString()} {

                    importableWords.length === 1

                      ? 'word'

                      : 'words'

                  }

                </button>

              )}

            </div>

          </>

        )}

      </div>

    </dialog>

  )

}
