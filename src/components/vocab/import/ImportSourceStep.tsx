import { useRef, useState } from 'react'
import { Upload, ClipboardPaste, FileText } from 'lucide-react'

import type {
  ImportParseOptions
} from '../../../types/vocabImport'

import {
  MAX_IMPORT_CHARACTERS
} from '../../../utils/vocabImport'


// ========================================
// Component properties
// ========================================

interface ImportSourceStepProps {
  text: string
  onTextChange: (text: string) => void
  options: ImportParseOptions
  onOptionsChange: (options: ImportParseOptions) => void
  onLoadingChange: (loading: boolean) => void
}


// ========================================
// Sample vocabulary
// ========================================

const SAMPLE_TEXT = [
  'Japanese\tFurigana\tMeaning\tPart of Speech',
  '地理\t[ちり]\tGeography\tNoun',
  '島\t[しま]\tIsland\tNoun',
  '楽しむ\t[たの]しむ\tTo enjoy\tVerb',
  '美しい\t[うつく]しい\tBeautiful\tAdjective',
  '勉強\t[べんきょう]\tStudy; to study\tNoun, Verb'
].join('\n')

const MAX_FILE_SIZE = 8_000_000


// ========================================
// Import source component
// ========================================

export default function ImportSourceStep({
  text,
  onTextChange,
  options,
  onOptionsChange,
  onLoadingChange
}: ImportSourceStepProps) {

  const fileInputRef = useRef<HTMLInputElement>(null)
  const loadingRef = useRef(false)

  const [fileName, setFileName] = useState('')
  const [fileError, setFileError] = useState('')
  const [loading, setLoading] = useState(false)


  // ========================================
  // Read uploaded vocabulary file
  // ========================================

  async function handleFile(file: File) {

    if (loadingRef.current) {
      return
    }

    setFileError('')

    // Validate the file extension.

    if (!/\.(csv|tsv|txt|xlsx|xls)$/i.test(file.name)) {
      setFileError(
        'Please select a CSV, TSV, TXT, or Excel file.'
      )
      return
    }

    // Validate file size before reading.

    if (file.size > MAX_FILE_SIZE) {
      setFileError(
        'The selected file is too large. ' +
        'The maximum file size is 8 MB.'
      )
      return
    }

    // Lock source controls and wizard navigation.

    loadingRef.current = true
    setLoading(true)
    onLoadingChange(true)

    try {

      const buffer = await file.arrayBuffer()

      const isExcel =
        /\.(xlsx|xls)$/i.test(file.name)


      // ========================================
      // Excel workbook
      // ========================================

      if (isExcel) {
        const { importExcelFile } = await import(
          '../../../utils/excelImport'
        )

        const content = importExcelFile(buffer)

        onTextChange(content)
        setFileName(file.name)

        onOptionsChange({
          delimiter: '\t',
          hasHeader: 'auto'
        })

        return
      }


      // ========================================
      // Standard text file
      // ========================================

      let content: string

      // Strict UTF-8 decoding prevents malformed
      // Japanese characters from being imported.

      try {
        content = new TextDecoder('utf-8', {
          fatal: true
        }).decode(buffer)

      } catch {

        throw new Error(
          'The file could not be decoded as UTF-8. ' +
          'Save it using UTF-8 encoding and try again.'
        )
      }

      // Validate the decoded character count.

      if (content.length > MAX_IMPORT_CHARACTERS) {
        throw new Error(
          'The selected file contains too much text.'
        )
      }

      // Reject unsupported encodings and binary data.

      if (content.includes('\u0000')) {
        throw new Error(
          'Unsupported file encoding. ' +
          'Save the file as UTF-8 and try again.'
        )
      }

      // Reject empty files.

      if (!content.trim()) {
        throw new Error(
          'The selected file contains no vocabulary data.'
        )
      }

      // Replace existing source text only
      // after validation succeeds.

      onTextChange(content)
      setFileName(file.name)

      onOptionsChange({
        delimiter: 'auto',
        hasHeader: 'auto'
      })

    } catch (error) {

      setFileError(
        error instanceof Error
          ? error.message
          : 'Unable to read the selected file.'
      )

    } finally {

      // Always release the loading lock.

      loadingRef.current = false
      setLoading(false)
      onLoadingChange(false)
    }
  }


  // ========================================
  // Load sample vocabulary
  // ========================================

  function handleLoadExample() {

    onTextChange(SAMPLE_TEXT)

    setFileName('')
    setFileError('')

    onOptionsChange({
      delimiter: 'auto',
      hasHeader: 'auto'
    })
  }


  // ========================================
  // Clear vocabulary source
  // ========================================

  function handleClear() {

    onTextChange('')

    setFileName('')
    setFileError('')
  }


  // ========================================
  // Handle manual source editing
  // ========================================

  function handleTextChange(value: string) {

    onTextChange(value)

    setFileName('')
    setFileError('')
  }


  // ========================================
  // Render source step
  // ========================================

  return (

    <section
      className="import-step-content"
      aria-busy={loading}
    >

      {/* Step heading */}

      <div className="import-step-heading">

        <h3>Vocabulary source</h3>

        <p>
          Paste vocabulary directly or 
          upload a supported file.
        </p>

      </div>


      {/* Source actions */}

      <div className="import-source-actions">

        {/* Upload file */}

        <button
          type="button"
          className="import-source-button"
          disabled={loading}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={22} />

          <strong>
            {loading ? 'Reading file...' : 'Upload file'}
          </strong>

          <small>
            CSV, TSV, TXT, or Excel
          </small>

        </button>


        {/* Load example */}

        <button
          type="button"
          className="import-source-button"
          disabled={loading}
          onClick={handleLoadExample}
        >
          <ClipboardPaste size={22} />

          <strong>Load example</strong>

          <small>Try a sample vocabulary list</small>

        </button>


        {/* Hidden file input */}

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv,.tsv,.txt"
          disabled={loading}
          hidden
          onChange={event => {

            const file = event.target.files?.[0]

            // Reset immediately so the same file
            // can be selected again.

            event.target.value = ''

            if (file) {
              void handleFile(file)
            }
          }}
        />

      </div>


      {/* Uploaded file indicator */}

      {fileName && (

        <div className="import-file-indicator">

          <FileText size={16} />

          <span>{fileName}</span>

          <small>Loaded</small>

        </div>

      )}


      {/* File validation errors */}

      {fileError && (

        <div
          className="vocab-error"
          role="alert"
        >
          {fileError}
        </div>

      )}


      {/* Source text header */}

      <div className="import-text-header">

        <label htmlFor="import-source-text">
          Vocabulary data
        </label>

        <button
          type="button"
          className="import-text-button"
          disabled={!text || loading}
          onClick={handleClear}
        >
          Clear
        </button>

      </div>


      {/* Editable vocabulary source */}

      <textarea
        id="import-source-text"
        className="import-source-textarea"
        placeholder={
          'Japanese\tMeaning\n地理\tGeography\n島\tIsland'
        }
        value={text}
        rows={9}
        disabled={loading}
        spellCheck={false}
        onChange={event =>
          handleTextChange(event.target.value)
        }
      />


      {/* Source information */}

      <div className="import-source-hint">

        <span>
          Japanese and English meaning are required.
        </span>

        <span>
          {text.length.toLocaleString()} characters
        </span>

      </div>


      {/* Parsing options */}

      <div className="import-options-grid">

        {/* Delimiter selection */}

        <label className="form-field">

          <span>Delimiter</span>

          <select
            value={options.delimiter ?? 'auto'}
            disabled={loading}
            onChange={event => {

              const delimiter =
                event.target.value === '\t'
                  ? '\t'
                  : event.target.value === ','
                    ? ','
                    : 'auto'

              onOptionsChange({
                ...options,
                delimiter
              })
            }}
          >
            <option value="auto">
              Auto-detect
            </option>

            <option value={'\t'}>
              Tab (TSV)
            </option>

            <option value=",">
              Comma (CSV)
            </option>

          </select>

        </label>


        {/* Header selection */}

        <label className="form-field">

          <span>Header row</span>

          <select
            value={
              options.hasHeader === true
                ? 'yes'
                : options.hasHeader === false
                  ? 'no'
                  : 'auto'
            }
            disabled={loading}
            onChange={event => {

              onOptionsChange({
                ...options,

                hasHeader:
                  event.target.value === 'yes'
                    ? true
                    : event.target.value === 'no'
                      ? false
                      : 'auto'
              })
            }}
          >
            <option value="auto">
              Auto-detect
            </option>

            <option value="yes">
              First row is header
            </option>

            <option value="no">
              No header
            </option>

          </select>

        </label>

      </div>

    </section>

  )
}