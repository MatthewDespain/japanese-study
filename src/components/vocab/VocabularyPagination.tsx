import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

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
    if (draft !== null && /^\d+$/.test(draft.trim())) {
      const parsed = Number(draft)
      if (Number.isFinite(parsed)) onCommit(Math.min(max, Math.max(1, parsed)))
    }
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
  disabled: boolean
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
}

export default function VocabularyPagination({ page, pageCount, pageSize, disabled, onPageChange, onPageSizeChange }: PaginationProps) {
  return (
    <nav className="vocab-pagination" aria-label="Vocabulary pagination">
      <label className="vocab-page-size">
        Words per page
        <NumberField key={`size-${pageSize}`} label="Words per page" value={pageSize} max={1000} disabled={disabled} onCommit={onPageSizeChange} />
      </label>
      <div className="vocab-page-navigation">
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
