import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Copy } from 'lucide-react'
import { getLibraryPage } from '../../library/pagination'
import type { ImportRowStatus, ImportValidationResult, ValidatedImportRow } from '../types'

export interface ImportPreviewColumn<Entry, Code extends string> {
  key: string
  label: string
  className?: string
  render: (row: ValidatedImportRow<Entry, Code>) => ReactNode
}

interface ImportPreviewProps<Entry, Code extends string> {
  result: ImportValidationResult<Entry, Code>
  columns: readonly ImportPreviewColumn<Entry, Code>[]
  title: string
  description: string
  emptyMessage: string
  children?: ReactNode
  onEditSourceRow?: (rowNumber: number) => void
}

const PAGE_SIZE = 25
const FILTER_OPTIONS = [
  { value: 'total', label: 'All rows' },
  { value: 'valid', label: 'Valid' },
  { value: 'duplicate', label: 'Duplicates' },
  { value: 'invalid', label: 'Invalid' }
] as const
const STATUSES = {
  valid: { label: 'Valid', Icon: CheckCircle2 },
  duplicate: { label: 'Duplicate', Icon: Copy },
  invalid: { label: 'Invalid', Icon: AlertCircle }
}

function RowStatus({ status }: { status: ImportRowStatus }) {
  const { Icon, label } = STATUSES[status]
  return <span className={`import-row-status ${status}`}><Icon size={13} />{label}</span>
}

export default function ImportPreviewStep<Entry, Code extends string>({
  result, columns, title, description, emptyMessage, children, onEditSourceRow
}: ImportPreviewProps<Entry, Code>) {
  const [filter, setFilter] = useState<typeof FILTER_OPTIONS[number]['value']>('total')
  const [requestedPage, setPage] = useState(1)
  const { rows, summary } = result
  const rowNumbers = useMemo(() => new Map(rows.map((row, index) => [row.rowNumber, index + 1])), [rows])
  const filteredRows = useMemo(() => filter === 'total' ? rows : rows.filter(row => row.status === filter), [rows, filter])
  const { page, pageCount, firstIndex, pageEntries } = getLibraryPage(filteredRows, requestedPage, PAGE_SIZE)

  return (
    <section className="import-step-content">
      <div className="import-step-heading">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>

      <div className="import-summary-grid">
        {FILTER_OPTIONS.map(({ value, label }) => (
          <div key={value} className={value === 'total' ? 'import-summary-card' : `import-summary-card import-${value}`}>
            <strong>{summary[value].toLocaleString()}</strong>
            <span>{value === 'total' ? 'Total rows' : label}</span>
          </div>
        ))}
      </div>

      <div className="import-preview-filters" aria-label="Filter import preview">
        {FILTER_OPTIONS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            className={`import-filter-button ${filter === value ? 'active' : ''}`}
            aria-pressed={filter === value}
            onClick={() => { setFilter(value); setPage(1) }}
          >
            {label}
            <span>{summary[value].toLocaleString()}</span>
          </button>
        ))}
      </div>

      <div className="import-table-container">
        <table className="import-table import-preview-table">
          <thead>
            <tr>
              <th scope="col">Row</th>
              {columns.map(column => <th key={column.key} scope="col">{column.label}</th>)}
              <th scope="col">Status</th>
              <th scope="col">Issues</th>
            </tr>
          </thead>
          <tbody>
            {pageEntries.map(row => (
              <tr key={row.rowNumber} className={`import-preview-row ${row.status}${row.status !== 'valid' && onEditSourceRow ? ' import-source-link' : ''}`}
                onClick={row.status !== 'valid' && onEditSourceRow ? () => onEditSourceRow(row.rowNumber) : undefined}>
                <td className="import-row-number">{rowNumbers.get(row.rowNumber)}</td>
                {columns.map(column => <td key={column.key} className={column.className}>{column.render(row)}</td>)}
                <td>{row.status !== 'valid' && onEditSourceRow ?
                  <button type="button" className="import-edit-source-row" title="Edit this row in Source" aria-label={`Edit source row ${rowNumbers.get(row.rowNumber)}`}
                    onClick={event => { event.stopPropagation(); onEditSourceRow(row.rowNumber) }}><RowStatus status={row.status} /></button>
                    : <RowStatus status={row.status} />}</td>
                <td className="import-row-issues">
                  {row.issues.length ? (
                    <div className="import-issue-list">
                      {row.issues.map((issue, index) => (
                        <span key={`${issue.code}-${index}`} className={`import-row-issue ${issue.severity}`}>{issue.message}</span>
                      ))}
                    </div>
                  ) : '—'}
                </td>
              </tr>
            ))}
            {pageEntries.length === 0 && (
              <tr><td colSpan={columns.length + 3} className="import-empty-preview">{emptyMessage}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="import-pagination">
        <span className="import-pagination-info">
          Showing{' '}{filteredRows.length ? (firstIndex + 1).toLocaleString() : '0'}
          {'–'}{(firstIndex + pageEntries.length).toLocaleString()} of {filteredRows.length.toLocaleString()} rows
        </span>
        <div className="import-pagination-actions">
          <button type="button" className="icon-button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft size={17} />
          </button>
          <span>Page {page} of {pageCount}</span>
          <button type="button" className="icon-button" aria-label="Next page" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
      {children}
    </section>
  )
}
