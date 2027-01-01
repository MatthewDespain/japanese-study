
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

import type { VocabularyWord } from '../../types/vocab'
import type { FolderNode } from '../../../../shared/folders/types'

import type {
  VocabularyFolderAssignment
} from '../../folders/types/folderAssignment'

import {
  createEmptyAssignment
} from '../../folders/types/folderAssignment'

import type {
  ImportColumnMapping,
  ImportValidationResult,
  BulkImportResult,
  BulkImportSummary
} from '../types/vocabImport'

import type { ImportParseOptions, ParsedImportDocument } from '../../../../shared/import/types'
import { resolveImportNavigation } from '../../../../shared/import/navigation'
import type { ImportStep } from '../../../../shared/import/navigation'
import ModalDialog from '../../../../shared/components/ModalDialog'
import { DISCARD_ESCAPE_DELAY_MS } from '../../../../shared/components/discardEscape'
import ImportStepper from '../../../../shared/import/components/ImportStepper'
import ImportMappingStep from '../../../../shared/import/components/ImportMappingStep'
import {
  createEmptyColumnMapping, parseImportText, suggestColumnMapping, validateColumnMapping, VOCABULARY_IMPORT_FIELDS
} from '../utils/vocabularyImportSource'
import { validateImport, getImportableVocabulary } from '../utils/vocabImport'

import {
  normalizeAssignment
} from '../../folders/utils/folderAssignmentUtils'

import VocabularyFolderPicker from '../../folders/components/VocabularyFolderPicker'
import { getImportSourceRowRange } from '../../../../shared/import/delimitedText'
import VocabularyImportSourceStep from './VocabularyImportSourceStep'
import VocabularyImportPreviewStep from './VocabularyImportPreviewStep'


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
  ) => BulkImportResult | Promise<BulkImportResult>

  onClose: () => void
}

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

  const [discardOpen, setDiscardOpen] = useState(false)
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
  const [sourceSelection, setSourceSelection] = useState<{ start: number; end: number } | null>(null)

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

  function editSourceRow(rowNumber: number) {
    if (!document || sourceLoading || importBlocked || completedImport) return
    setSourceSelection(getImportSourceRowRange(text, document.delimiter, rowNumber))
    setStep(0)
    setError('')
  }

  function navigateToStep(targetStep: ImportStep) {
    if (sourceLoading || importBlocked || completedImport || targetStep === step) return
    setSourceSelection(null)
    const next = resolveImportNavigation({
      currentStep: step, targetStep, text, options, document, mapping,
      parse: parseImportText,
      suggestMapping: suggestColumnMapping,
      validateMapping: validateColumnMapping,
      hasValidRows: (source, columns) => validateImport(source, columns, words).summary.valid > 0,
      messages: {
        missingSource: 'Enter or upload vocabulary data first.',
        emptyRows: 'The source contains no vocabulary rows.',
        parseFailure: 'Unable to parse the vocabulary source.',
        noValidRows: 'There are no valid vocabulary rows to import.'
      }
    })
    if (next.preparedSource) {
      setDocument(next.preparedSource.document)
      setMapping(next.preparedSource.mapping)
    }
    setError(next.error ?? '')
    setStep(next.step)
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

  async function handleImport() {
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

      const result = await onImport(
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

    if (sourceLoading || discardOpen || (importLockRef.current && !completedImport)) {
      return
    }

    // Completed and empty import
    // sessions can close directly.

    if (
      completedImport ||
      !text.trim()
    ) {
      onClose()
      return
    }

    // Protect unfinished import sessions.

    setDiscardOpen(true)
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
    <>
    <dialog
      ref={dialogRef}
      className="import-dialog"
      aria-labelledby="vocab-import-title"
      onKeyDownCapture={event => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) handleRequestClose()
      }}
      onCancel={event => {
        event.preventDefault()
        event.stopPropagation()
        handleRequestClose()
      }}
      onClose={() => {
        // Recover if the browser closes the native dialog without a cancel event.
        const dialog = dialogRef.current
        if (!dialog?.isConnected || dialog.open) return
        dialog.showModal()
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

      <ImportStepper
        steps={STEPS}
        currentStep={step}
        completed={Boolean(completedImport)}
        disabled={navigationDisabled}
        onStep={navigateToStep}
      />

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
            the uploaded file indicator and source controls.
            ======================================== */}

        {!completedImport && (
          <div
            className="import-source-panel"
            hidden={step !== 0}
          >
            <VocabularyImportSourceStep
              sourceSelection={sourceSelection}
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
              fields={VOCABULARY_IMPORT_FIELDS}
              errors={mappingErrors}
              title="Map vocabulary columns"
              description="Match the columns in your source to the vocabulary fields."
              onReset={() => {
                setMapping(suggestColumnMapping(document))
                setError('')
              }}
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
            <VocabularyImportPreviewStep
              onEditSourceRow={editSourceRow}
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
                    size={17}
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
            className="error-notice"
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
    {discardOpen && <ModalDialog
      role="alertdialog"
      escapeDelayMs={DISCARD_ESCAPE_DELAY_MS} onEscape={onClose}
      title="Discard this import?"
      onClose={() => setDiscardOpen(false)}
      actions={<>
        <button type="button" className="secondary-button" onClick={() => setDiscardOpen(false)}>Keep editing</button>
        <button type="button" className="primary-button app-modal-discard" onClick={onClose}>Discard import</button>
      </>}
    >
      <p>Your source text, column mappings, and folder selections will be lost. No vocabulary from this unfinished import will be saved. Press Escape again to discard, or choose Keep editing.</p>
    </ModalDialog>}
    </>
  )
}
