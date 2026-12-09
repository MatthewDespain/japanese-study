import { ArrowRight, RotateCcw } from 'lucide-react'

import type {
  ImportField,
  ImportColumnMapping,
  ParsedImportDocument
} from '../../../types/vocabImport'

import {
  suggestColumnMapping,
  validateColumnMapping
} from '../../../utils/vocabImport'

interface ImportMappingStepProps {
  document: ParsedImportDocument
  mapping: ImportColumnMapping
  onChange: (mapping: ImportColumnMapping) => void
}

const FIELDS: {
  id: ImportField
  label: string
  required: boolean
}[] = [
  {
    id: 'japanese',
    label: 'Japanese',
    required: true
  },
  {
    id: 'furigana',
    label: 'Furigana',
    required: false
  },
  {
    id: 'meaning',
    label: 'English meaning',
    required: true
  },
  {
    id: 'partOfSpeech',
    label: 'Part of speech',
    required: false
  }
]

export default function ImportMappingStep({
  document,
  mapping,
  onChange
}: ImportMappingStepProps) {

  const errors = validateColumnMapping(
    mapping,
    document.columnCount
  )

  const sampleRows = document.rows.slice(0, 5)

  // ========================================
  // Update a mapped column
  // ========================================

  function updateMapping(
    field: ImportField,
    column: number | null
  ) {
    onChange({
      ...mapping,
      [field]: column
    })
  }

  return (
    <section className="import-step-content">

      <div className="import-step-heading">
        <h3>Map vocabulary columns</h3>
        <p>
          Match the columns in your source to the vocabulary fields.
        </p>
      </div>

      <div className="import-detected-format">

        <span>
          {document.delimiter === '\t' ? 'TSV' : 'CSV'}
        </span>

        <span>{document.columnCount} columns</span>

        <span>
          {document.rows.length.toLocaleString()} rows
        </span>

        <span>
          {document.hasHeader ? 'Header detected' : 'No header'}
        </span>

      </div>

      <div className="import-mapping-header">
        <strong>Column mapping</strong>

        <button
          type="button"
          className="import-text-button"
          onClick={() => onChange(suggestColumnMapping(document))}
        >
          <RotateCcw size={13} />
          Reset mapping
        </button>
      </div>

      <div className="import-mapping-list">

        {FIELDS.map(field => (

          <div
            key={field.id}
            className="import-mapping-row"
          >

            <div className="import-mapping-field">

              <label htmlFor={`import-map-${field.id}`}>
                {field.label}
                {field.required ? ' *' : ''}
              </label>

              <small>
                {field.required ? 'Required' : 'Optional'}
              </small>

            </div>

            <ArrowRight
              size={16}
              className="import-mapping-arrow"
            />

            <select
              id={`import-map-${field.id}`}
              value={mapping[field.id] ?? ''}
              onChange={event => {
                updateMapping(
                  field.id,
                  event.target.value === ''
                    ? null
                    : Number(event.target.value)
                )
              }}
            >

              <option value="">
                Not mapped
              </option>

              {document.headers.map((header, index) => {

                const usedByAnotherField = FIELDS.some(
                  other =>
                    other.id !== field.id &&
                    mapping[other.id] === index
                )

                return (
                  <option
                    key={index}
                    value={index}
                    disabled={usedByAnotherField}
                  >
                    {index + 1}. {header}
                  </option>
                )
              })}

            </select>

          </div>

        ))}

      </div>

      {errors.length > 0 && (
        <div className="vocab-error" role="alert">
          {errors.map(error => (
            <div key={error}>{error}</div>
          ))}
        </div>
      )}

      <div className="import-mapping-header">
        <strong>Source preview</strong>
        <small>First 5 rows</small>
      </div>

      <div className="import-table-container">

        <table className="import-table">

          <thead>
            <tr>
              <th>Row</th>

              {document.headers.map((header, index) => (
                <th key={index}>{header}</th>
              ))}
            </tr>
          </thead>

          <tbody>

            {sampleRows.map((row, rowIndex) => (

              <tr key={row.rowNumber}>

                <td>{rowIndex + 1}</td>

                {document.headers.map((_, index) => (

                  <td key={index}>
                    {row.cells[index] || '—'}
                  </td>

                ))}

              </tr>

            ))}

          </tbody>

        </table>

      </div>

    </section>
  )
}