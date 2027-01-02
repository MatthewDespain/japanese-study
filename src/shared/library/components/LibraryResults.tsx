import { navigationMotionEnabled } from '../../settings/appearance/appearanceRuntime'
import type { ReactNode } from 'react'
import { ArrowUp } from 'lucide-react'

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
      <div className="library-results-footer">
        <button type="button" className="secondary-button library-back-to-top" aria-label="Back to top of library" title="Back to top of library"
          onClick={() => window.scrollTo({ top: 0, behavior: navigationMotionEnabled() ? 'smooth' : 'instant' })}>
          <ArrowUp size={14} aria-hidden="true" /> Top
        </button>
        {footer}
      </div>
    </div>
  )
}
