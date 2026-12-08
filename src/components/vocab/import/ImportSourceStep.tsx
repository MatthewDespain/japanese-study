import { useRef, useState } from 'react'
import { Upload, ClipboardPaste, FileText } from 'lucide-react'

import type {
  ImportParseOptions
} from '../../../types/vocabImport'

import {
  MAX_IMPORT_CHARACTERS
} from '../../../utils/vocabImport'

interface ImportSourceStepProps {
  text: string
  onTextChange: (text: string) => void
  options: ImportParseOptions
  onOptionsChange: (options: ImportParseOptions) => void
}

const SAMPLE_TEXT = [
  'Japanese\tFurigana\tMeaning\tPart of Speech',
  '地理\t[ちり]\tGeography\tNoun',
  '島\t[しま]\tIsland\tNoun',
  '楽しむ\t[たの]しむ\tTo enjoy\tVerb',
  '美しい\t[うつく]しい\tBeautiful\tAdjective',
  '勉強\t[べんきょう]\tStudy; to study\tNoun, Verb'
].join('\n')

export default function ImportSourceStep({
  text,
  onTextChange,
  options,
  onOptionsChange
}: ImportSourceStepProps) {

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')
  const [fileError, setFileError] = useState('')
  const [loading, setLoading] = useState(false)

  // ========================================
  // Read uploaded vocabulary file
  // ========================================

  async function handleFile(file: File) {
    setFileError('')

    if (!/\.(csv|tsv|txt)$/i.test(file.name)) {
      setFileError('Please select a CSV, TSV, or TXT file.')
      return
    }

    if (file.size > 8_000_000) {
      setFileError('The selected file is too large.')
      return
    }

    setLoading(true)

    try {
      const content = await file.text()

      if (content.length > MAX_IMPORT_CHARACTERS) {
        throw new Error('The selected file contains too much text.')
      }

      if (content.includes('\u0000')) {
        throw new Error(
          'Unsupported file encoding. Save the file as UTF-8 and try again.'
        )
      }

      onTextChange(content)
      setFileName(file.name)

    } catch (error) {

      setFileError(
        error instanceof Error
          ? error.message
          : 'Unable to read the selected file.'
      )

    } finally {

      setLoading(false)

      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  // ========================================
  // Render source controls
  // ========================================

  return (
    <section className="import-step-content">

      <div className="import-step-heading">
        <h3>Vocabulary source</h3>
        <p>
          Paste vocabulary from a spreadsheet or upload a text file.
        </p>
      </div>

      <div className="import-source-actions">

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

          <small>CSV, TSV, or TXT</small>
        </button>

        <button
          type="button"
          className="import-source-button"
          disabled={loading}
          onClick={() => {
            onTextChange(SAMPLE_TEXT)
            setFileName('')
            setFileError('')
            onOptionsChange({
              delimiter: 'auto',
              hasHeader: 'auto'
            })
          }}
        >
          <ClipboardPaste size={22} />
          <strong>Load example</strong>
          <small>Try a sample vocabulary list</small>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.tsv,.txt"
          hidden
          onChange={event => {
            const file = event.target.files?.[0]

            if (file) {
              void handleFile(file)
            }
          }}
        />

      </div>

      {fileName && (
        <div className="import-file-indicator">
          <FileText size={16} />
          <span>{fileName}</span>
          <small>Loaded</small>
        </div>
      )}

      {fileError && (
        <div className="vocab-error" role="alert">
          {fileError}
        </div>
      )}

      <div className="import-text-header">
        <label htmlFor="import-source-text">
          Vocabulary data
        </label>

        <button
          type="button"
          className="import-text-button"
          disabled={!text || loading}
          onClick={() => {
            onTextChange('')
            setFileName('')
            setFileError('')
          }}
        >
          Clear
        </button>
      </div>

      <textarea
        id="import-source-text"
        className="import-source-textarea"
        placeholder={'Japanese\tMeaning\n地理\tGeography\n島\tIsland'}
        value={text}
        rows={9}
        disabled={loading}
        spellCheck={false}
        onChange={event => {
          onTextChange(event.target.value)
          setFileName('')
          setFileError('')
        }}
      />

      <div className="import-source-hint">
        <span>
          Japanese and English meaning are required.
        </span>

        <span>
          {text.length.toLocaleString()} characters
        </span>
      </div>

      <div className="import-options-grid">

        <label className="form-field">
          <span>Delimiter</span>

          <select
            value={options.delimiter ?? 'auto'}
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
            <option value="auto">Auto-detect</option>
            <option value={'\t'}>Tab (TSV)</option>
            <option value=",">Comma (CSV)</option>
          </select>
        </label>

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
            <option value="auto">Auto-detect</option>
            <option value="yes">First row is header</option>
            <option value="no">No header</option>
          </select>
        </label>

      </div>

    </section>
  )
}