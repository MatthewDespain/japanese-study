import type { ReactNode } from 'react'

interface LibraryResultsProps {
  table: ReactNode
  emptyState: ReactNode
  footer: ReactNode
  onClearSelection: () => void
}

export default function LibraryResults({ table, emptyState, footer, onClearSelection }: LibraryResultsProps) {
  return (
    <div className="library-results" onClick={event => {
      if (event.target === event.currentTarget) onClearSelection()
    }}>
      {table ?? (
        <div className="library-empty-state" onClick={event => {
          if (!(event.target instanceof Element) || !event.target.closest('button')) onClearSelection()
        }}>
          {emptyState}
        </div>
      )}
      <div className="library-results-footer">{footer}</div>
    </div>
  )
}
