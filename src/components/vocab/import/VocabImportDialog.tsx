
import { useEffect, useMemo, useRef, useState } from 'react'

import {
  X,
  Check,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Download,
  Folder,
  Plus,
  Layers,
  ListFilter
} from 'lucide-react'

import type { VocabularyWord } from '../../../types/vocab'
import type { FolderNode } from '../../../types/folder'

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

type ImportStep = 0 | 1 | 2 | 3

const STEPS = [
  'Source',
  'Mapping',
  'Preview',
  'Folders'
] as const

// ========================================
// Import dialog component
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
  const importLockRef = useRef(false)

  // ========================================
  // Wizard state
  // ========================================

  const [step, setStep] = useState<ImportStep>(0)
  const [error, setError] = useState('')

  // ========================================
  // Import operation state
  // ========================================

  const [completedImport, setCompletedImport] =
    useState<BulkImportSummary | null>(null)

  const [importBlocked, setImportBlocked] =
    useState(false)

  const [sourceLoading, setSourceLoading] =
    useState(false)

  // ========================================
  // Source state
  // ========================================

  const [text, setText] = useState('')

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
  // Derived validation results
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

  const importableWords = useMemo(() => {
    return validationResult
      ? getImportableVocabulary(validationResult)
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

  // Reset scrolling when navigating between
  // steps or displaying import completion.

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0
    }

    if (dialogRef.current) {
      dialogRef.current.scrollTop = 0
    }
  }, [step, completedImport])

  // ========================================
  // Update source text
  // ========================================

  function updateText(value: string) {
    setText(value)

    // Source changes invalidate previous
    // parsing and column mappings.

    setDocument(null)
    setMapping(createEmptyColumnMapping())

    setStep(0)
    setError('')
  }

  // ========================================
  // Update parsing options
  // ========================================

  function updateOptions(value: ImportParseOptions) {
    setOptions(value)

    setDocument(null)
    setMapping(createEmptyColumnMapping())

    setError('')
  }

  // ========================================
  // Navigate to a specific import step
  // ========================================

  function navigateToStep(targetStep: ImportStep) {
    if (
      sourceLoading ||
      importBlocked ||
      completedImport ||
      targetStep === step
    ) {
      return
    }

    setError('')

    // Previous steps are always accessible
    // during an active import session.

    if (targetStep < step) {
      setStep(targetStep)
      return
    }

    // ========================================
    // Validate and parse source
    // ========================================

    if (!text.trim()) {
      setError(
        'Enter or upload vocabulary data first.'
      )

      setStep(0)
      return
    }

    let nextDocument = document
    let nextMapping = mapping

    // Parse only if the source has changed
    // or has not yet been parsed.

    if (!nextDocument) {
      try {
        nextDocument = parseImportText(
          text,
          options
        )

        if (nextDocument.rows.length === 0) {
          throw new Error(
            'The source contains no vocabulary rows.'
          )
        }

        nextMapping = suggestColumnMapping(
          nextDocument
        )

        setDocument(nextDocument)
        setMapping(nextMapping)

      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : 'Unable to parse the vocabulary source.'
        )

        setStep(0)
        return
      }
    }

    // Mapping requires only a successfully
    // parsed source document.

    if (targetStep === 1) {
      setStep(1)
      return
    }

    // ========================================
    // Validate column mapping
    // ========================================

    const errors = validateColumnMapping(
      nextMapping,
      nextDocument.columnCount
    )

    if (errors.length > 0) {
      setError(errors.join(' '))
      setStep(1)
      return
    }

    // Preview requires a valid mapping.

    if (targetStep === 2) {
      setStep(2)
      return
    }

    // ========================================
    // Validate importable vocabulary
    // ========================================

    const result = validateImport(
      nextDocument,
      nextMapping,
      words
    )

    if (result.summary.valid === 0) {
      setError(
        'There are no valid vocabulary rows to import.'
      )

      setStep(2)
      return
    }

    // All prerequisites have been satisfied.

    setStep(3)
  }

  // ========================================
  // Move forward through the wizard
  // ========================================

  function handleNext() {
    if (step < 3) {
      navigateToStep(
        (step + 1) as ImportStep
      )
    }
  }

  // ========================================
  // Move backward through the wizard
  // ========================================

  function handleBack() {
    if (step > 0) {
      navigateToStep(
        (step - 1) as ImportStep
      )
    }
  }

  // ========================================
  // Execute vocabulary import
  // ========================================

  function handleImport() {
    // Prevent repeated submissions.

    if (
      importLockRef.current ||
      completedImport ||
      importBlocked ||
      sourceLoading ||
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
      // Revalidate against the current
      // vocabulary library.

      const freshResult = validateImport(
        document,
        mapping,
        words
      )

      const freshInputs =
        getImportableVocabulary(freshResult)

      if (freshInputs.length === 0) {
        setError(
          'There are no valid vocabulary entries to import.'
        )

        setStep(2)
        return
      }

      // Return to preview if the validation
      // results have changed.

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

      // Execute the bulk storage operation.

      const result = onImport(
        freshResult,
        assignment
      )

      // Handle unsuccessful imports.

      if (!result.success) {
        setError(result.error)

        if (result.rollbackFailed) {
          setImportBlocked(true)
        }

        return
      }

      // Preserve successful import results.

      importSucceeded = true

      setCompletedImport(result.summary)

    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'An unexpected import error occurred.'
      )

      // Prevent uncertain storage operations
      // from being repeated.

      setImportBlocked(true)

    } finally {
      // Keep the submission lock engaged
      // after a successful import.

      if (!importSucceeded) {
        importLockRef.current = false
      }
    }
  }

  // ========================================
  // Start another import
  // ========================================

  function handleImportAnother() {
    if (!completedImport) {
      return
    }

    importLockRef.current = false

    // Reset operation state.

    setCompletedImport(null)
    setImportBlocked(false)
    setSourceLoading(false)
    setError('')

    // Reset source and parsing options.

    setText('')

    setOptions({
      delimiter: 'auto',
      hasHeader: 'auto'
    })

    // Reset parsed document and mapping.

    setDocument(null)
    setMapping(createEmptyColumnMapping())

    // Restore the original default
    // folder assignment.

    setAssignment(
      normalizeAssignment(
        initialAssignment ?? createEmptyAssignment(),
        nodes
      )
    )

    setStep(0)
  }

  // ========================================
  // Request dialog closure
  // ========================================

  function handleRequestClose() {
    // Prevent closure during file reading.

    if (sourceLoading) {
      return
    }

    // Completed, empty, and blocked import
    // sessions can close directly.

    if (
      completedImport ||
      importBlocked ||
      !text.trim()
    ) {
      onClose()
      return
    }

    // Protect unfinished import sessions.

    const confirmed = window.confirm(
      'Discard this import?\n\n' +
      'Your source text, column mappings, and folder selections will be lost. ' +
      'No vocabulary from this unfinished import will be saved.'
    )

    if (confirmed) {
      onClose()
    }
  }

  // ========================================
  // Determine navigation availability
  // ========================================

  const canContinue =
    step === 0
      ? Boolean(text.trim()) && !sourceLoading
      : step === 1
        ? Boolean(
            document &&
            mappingErrors.length === 0
          )
        : step === 2
          ? importableWords.length > 0
          : false

  const navigationDisabled =
    Boolean(completedImport) ||
    sourceLoading ||
    importBlocked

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
        handleRequestClose()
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
          disabled={sourceLoading}
          onClick={handleRequestClose}
        >
          <X size={20} />
        </button>
      </div>

      {/* ========================================
          Clickable wizard progress indicator
          ======================================== */}

      <nav
        className="import-stepper"
        aria-label="Import progress"
      >
        {STEPS.map((label, index) => (
          <button
            key={label}
            type="button"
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
            disabled={navigationDisabled}
            onClick={() =>
              navigateToStep(index as ImportStep)
            }
          >
            <span className="import-step-number">
              {completedImport || index < step
                ? <Check size={15} />
                : index + 1}
            </span>

            <span>{label}</span>
          </button>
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
            Step 1 — Vocabulary source

            Keep this component mounted throughout
            the active import session to preserve
            Excel workbook and worksheet state.
            ======================================== */}

        {!completedImport && (
          <div
            className="import-source-panel"
            hidden={step !== 0}
          >
            <ImportSourceStep
              text={text}
              onTextChange={updateText}
              options={options}
              onOptionsChange={updateOptions}
              onLoadingChange={setSourceLoading}
            />
          </div>
        )}

        {/* ========================================
            Step 2 — Column mapping
            ======================================== */}

        {!completedImport &&
          step === 1 &&
          document && (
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
            Step 3 — Import preview
            ======================================== */}

        {!completedImport &&
          step === 2 &&
          validationResult && (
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
              <h3>Choose folder assignments</h3>

              <p>
                All imported vocabulary will receive
                the same folder assignments.
              </p>
            </div>

            <VocabularyFolderPicker
              nodes={nodes}
              value={assignment}
              onChange={value => {
                setAssignment(value)

                if (!importBlocked) {
                  setError('')
                }
              }}
            />

            <div className="import-folder-summary">

              {/* Valid vocabulary */}

              <div className="import-folder-summary-card ready">
                <CheckCircle2
                  size={20}
                  aria-hidden="true"
                />

                <strong>
                  {importableWords.length.toLocaleString()}
                </strong>

                <span>
                  {importableWords.length === 1
                    ? 'Word ready to import'
                    : 'Words ready to import'}
                </span>
              </div>

              {/* Generated flashcards */}

              <div className="import-folder-summary-card">
                <Layers
                  size={20}
                  aria-hidden="true"
                />

                <strong>
                  {(importableWords.length * 2).toLocaleString()}
                </strong>

                <span>
                  Flashcards will be generated automatically.
                </span>
              </div>

              {/* Skipped vocabulary */}

              {validationResult && (
                <div className="import-folder-summary-card skipped">
                  <ListFilter
                    size={20}
                    aria-hidden="true"
                  />

                  <strong>
                    {(
                      validationResult.summary.duplicate +
                      validationResult.summary.invalid
                    ).toLocaleString()}
                  </strong>

                  <span>
                    {validationResult.summary.duplicate.toLocaleString()}
                    {' '}
                    {validationResult.summary.duplicate === 1
                      ? 'duplicate entry'
                      : 'duplicate entries'}
                    {' and '}
                    {validationResult.summary.invalid.toLocaleString()}
                    {' '}
                    {validationResult.summary.invalid === 1
                      ? 'invalid entry'
                      : 'invalid entries'}
                    {' will be skipped.'}
                  </span>
                </div>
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
                Your new vocabulary and flashcards
                have been added to your library.
              </p>
            </div>

            {/* Completion statistics */}

            <div className="import-completion-grid">
              <div className="import-completion-card">
                <strong>
                  {completedImport.imported.toLocaleString()}
                </strong>

                <span>Vocabulary imported</span>
              </div>

              <div className="import-completion-card">
                <strong>
                  {completedImport.flashcardsCreated.toLocaleString()}
                </strong>

                <span>Flashcards created</span>
              </div>

              <div className="import-completion-card skipped">
                <strong>
                  {completedImport.duplicatesSkipped.toLocaleString()}
                </strong>

                <span>Duplicates skipped</span>
              </div>

              <div className="import-completion-card skipped">
                <strong>
                  {completedImport.invalidSkipped.toLocaleString()}
                </strong>

                <span>Invalid rows skipped</span>
              </div>
            </div>

            {/* Destination folder summary */}

            <div className="import-destinations">
              <h4>Imported into</h4>

              {completedImport.destinations.map(destination => (
                <div
                  key={destination.folderId}
                  className="import-destination-row"
                >
                  <Folder
                    size={19}
                    className="import-destination-icon"
                    aria-hidden="true"
                  />

                  <span>{destination.path}</span>
                </div>
              ))}
            </div>

            {/* Existing data protection notice */}

            <div className="import-information">
              <strong>
                Your existing progress is preserved.
              </strong>

              <p>
                Imported vocabulary has been added
                to the selected folders. Existing
                words, flashcards, and review history
                have not been modified.
              </p>
            </div>
          </section>
        )}

        {/* Parsing, navigation, and storage errors */}

        {error && (
          <div
            className="vocab-error"
            role="alert"
          >
            {error}
          </div>
        )}
      </div>

      {/* ========================================
          Modal footer
          ======================================== */}

      <div className="import-dialog-footer">
        {completedImport ? (
          <>
            {/* Completed import footer */}

            <div className="import-footer-left">
              <small>
                {completedImport.imported.toLocaleString()} words imported
              </small>
            </div>

            <div className="import-footer-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={handleImportAnother}
              >
                <Plus size={16} />
                Import another list
              </button>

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
          <>
            {/* Active wizard footer */}

            <div className="import-footer-left">
              <button
                type="button"
                className="secondary-button"
                disabled={sourceLoading}
                onClick={handleRequestClose}
              >
                Cancel
              </button>

              <small>
                Step {step + 1} of {STEPS.length}
              </small>
            </div>

            <div className="import-footer-actions">
              {step > 0 && (
                <button
                  type="button"
                  className="secondary-button"
                  disabled={
                    importBlocked ||
                    sourceLoading
                  }
                  onClick={handleBack}
                >
                  <ArrowLeft size={15} />
                  Back
                </button>
              )}

              {step < 3 ? (
                <button
                  type="button"
                  className="primary-button"
                  disabled={
                    !canContinue ||
                    importBlocked ||
                    sourceLoading
                  }
                  onClick={handleNext}
                >
                  Continue
                  <ArrowRight size={15} />
                </button>
              ) : (
                <button
                  type="button"
                  className="primary-button"
                  disabled={
                    importableWords.length === 0 ||
                    importBlocked ||
                    sourceLoading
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
