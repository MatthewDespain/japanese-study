import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { parsePageNumber } from '../pagination'

interface NumberFieldProps {
  label: string
  value: number
  max: number
  disabled: boolean
  onCommit: (value: number) => void
}

// Keep an editable draft so users can type multi-digit values without
// changing the page on every keystroke. Enter or blur commits the value.
function NumberField({ label, value, max, disabled, onCommit }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  function commit() {
    const parsed = draft === null ? null : parsePageNumber(draft, max)
    if (parsed !== null) onCommit(parsed)
    setDraft(null)
  }
  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      title={`${label} (1–${max})`}
      value={draft ?? String(value)}
      disabled={disabled}
      onChange={event => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault()
          event.currentTarget.blur()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          setDraft(null)
        }
      }}
    />
  )
}

interface PaginationProps {
  page: number
  pageCount: number
  pageSize: number
  disabled?: boolean
  label: string
  pageSizeLabel: string
  maxPageSize?: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
}

export default function LibraryPagination({
  page, pageCount, pageSize, disabled = false, label, pageSizeLabel, maxPageSize = 1000,
  onPageChange, onPageSizeChange
}: PaginationProps) {
  return (
    <nav className="library-pagination" aria-label={label}>
      <label className="library-page-size">
        {pageSizeLabel}
        <NumberField key={`size-${pageSize}`} label={pageSizeLabel} value={pageSize} max={maxPageSize} disabled={disabled} onCommit={onPageSizeChange} />
      </label>
      <div className="library-page-navigation">
        <button type="button" aria-label="Previous page" title="Previous page" disabled={disabled || page <= 1} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft size={16} />
        </button>
        <NumberField key={`page-${page}-${pageCount}`} label="Page number" value={page} max={pageCount} disabled={disabled} onCommit={onPageChange} />
        <span> / {pageCount}</span>
        <button type="button" aria-label="Next page" title="Next page" disabled={disabled || page >= pageCount} onClick={() => onPageChange(page + 1)}>
          <ChevronRight size={16} />
        </button>
      </div>
    </nav>
  )
}
