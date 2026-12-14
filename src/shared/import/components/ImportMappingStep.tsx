import { ArrowRight, RotateCcw } from 'lucide-react'
import type { ColumnMapping, ImportFieldDefinition, ParsedImportDocument } from '../types'

interface ImportMappingStepProps<Field extends string> {
  document: ParsedImportDocument
  mapping: ColumnMapping<Field>
  fields: readonly ImportFieldDefinition<Field>[]
  errors: readonly string[]
  title: string
  description: string
  onChange: (mapping: ColumnMapping<Field>) => void
  onReset: () => void
}

export default function ImportMappingStep<Field extends string>({
  document, mapping, fields, errors, title, description, onChange, onReset
}: ImportMappingStepProps<Field>) {

  const sampleRows = document.rows.slice(0, 5)

  // ========================================
  // Update a mapped column
  // ========================================

  function updateMapping(
    field: Field,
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
        <h3>{title}</h3>
        <p>{description}</p>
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
          onClick={onReset}
        >
          <RotateCcw size={13} />
          Reset mapping
        </button>
      </div>

      <div className="import-mapping-list">

        {fields.map(field => (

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

                const usedByAnotherField = fields.some(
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
        <div className="error-notice" role="alert">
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