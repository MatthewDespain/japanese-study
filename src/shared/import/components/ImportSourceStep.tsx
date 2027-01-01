import { useEffect, useId, useRef, useState } from 'react'
import { Upload, ClipboardPaste, FileText } from 'lucide-react'
import { getImportFileError, IMPORT_FILE_EXTENSIONS, readImportFile } from '../sourceFile'
import type { ImportFileMessages } from '../sourceFile'
import type { ImportParseOptions } from '../types'

interface ImportSourceStepProps {
  text: string
  onTextChange: (text: string) => void
  options: ImportParseOptions
  onOptionsChange: (options: ImportParseOptions) => void
  onLoadingChange: (loading: boolean) => void
  title: string
  description: string
  label: string
  placeholder?: string
  hint?: string
  example?: { text: string; hint: string; label?: string }
  fileMessages?: ImportFileMessages
  inputId?: string
  sourceSelection?: { start: number; end: number } | null
}

export default function ImportSourceStep({
  text,
  onTextChange,
  options,
  onOptionsChange,
  onLoadingChange, title, description, label, placeholder, hint,
  example, fileMessages, inputId, sourceSelection
}: ImportSourceStepProps) {

  const generatedId = useId()
  const textId = inputId ?? generatedId
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const loadingRef = useRef(false)

  const [fileName, setFileName] = useState('')
  const [fileError, setFileError] = useState('')
  const [loading, setLoading] = useState(false)


  useEffect(() => {
    if (!sourceSelection) return
    const frame = requestAnimationFrame(() => {
      const field = sourceRef.current
      if (!field || field.closest('[hidden]')) return
      field.focus({ preventScroll: true })
      field.setSelectionRange(sourceSelection.start, sourceSelection.end)
      // Measure wrapping exactly as the textarea lays out text, then center the row.
      const style = getComputedStyle(field)
      const mirror = field.ownerDocument.createElement('div')
      Object.assign(mirror.style, {
        position: 'fixed', visibility: 'hidden', left: '-10000px',
        boxSizing: 'border-box', width: field.clientWidth + 'px',
        font: style.font, lineHeight: style.lineHeight, letterSpacing: style.letterSpacing,
        padding: style.padding, whiteSpace: 'pre-wrap', overflowWrap: 'break-word', tabSize: style.tabSize,
      })
      mirror.append(field.value.slice(0, sourceSelection.start))
      const marker = field.ownerDocument.createElement('span')
      marker.textContent = 'X'
      mirror.append(marker)
      field.ownerDocument.body.append(mirror)
      field.scrollTop = Math.max(0, marker.offsetTop - field.clientHeight / 3)
      mirror.remove()
      field.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [sourceSelection])

  async function handleFile(file: File) {
    if (loadingRef.current) return
    setFileError('')
    const validationError = getImportFileError(file)
    if (validationError) {
      setFileError(validationError)
      return
    }

    loadingRef.current = true
    setLoading(true)
    onLoadingChange(true)
    try {
      const source = await readImportFile(file, fileMessages)
      onTextChange(source.text)
      setFileName(file.name)
      onOptionsChange(source.options)
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Unable to read the selected file.')
    } finally {
      loadingRef.current = false
      setLoading(false)
      onLoadingChange(false)
    }
  }

  // ========================================
  // Load example source
  // ========================================

  function handleLoadExample() {

    if (!example) return
    onTextChange(example.text)

    setFileName('')
    setFileError('')

    onOptionsChange({
      delimiter: 'auto',
      hasHeader: 'auto'
    })
  }


  // ========================================
  // Clear import source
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

        <h3>{title}</h3>

        <p>{description}</p>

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


        {example && <button
          type="button"
          className="import-source-button"
          disabled={loading}
          onClick={handleLoadExample}
        >
          <ClipboardPaste size={22} />

          <strong>{example.label ?? 'Load example'}</strong>

          <small>{example.hint}</small>

        </button>}


        {/* Hidden file input */}

        <input
          ref={fileInputRef}
          type="file"
          accept={IMPORT_FILE_EXTENSIONS}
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
          className="error-notice"
          role="alert"
        >
          {fileError}
        </div>

      )}


      {/* Source text header */}

      <div className="import-text-header">

        <label htmlFor={textId}>{label}</label>

        <button
          type="button"
          className="import-text-button"
          disabled={!text || loading}
          onClick={handleClear}
        >
          Clear
        </button>

      </div>


      {/* Editable import source */}

      <textarea
        ref={sourceRef}
        id={textId}
        className="import-source-textarea"
        placeholder={placeholder}
        value={text}
        rows={9}
        disabled={loading}
        spellCheck={false}
        aria-describedby={textId + '-hint'}
        onKeyDown={event => {
          // Keep Shift+Tab available to leave the field using the keyboard.
          if (event.key !== 'Tab' || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
          event.preventDefault()
          const field = event.currentTarget
          field.setRangeText('\t', field.selectionStart, field.selectionEnd, 'end')
          handleTextChange(field.value)
        }}
        onChange={event =>
          handleTextChange(event.target.value)
        }
      />


      {/* Source information */}

      <div className="import-source-hint">

        <span id={textId + '-hint'}>
          {hint} Press Tab to insert a column separator.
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