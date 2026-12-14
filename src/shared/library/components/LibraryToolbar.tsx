import type { ReactNode } from 'react'
import { Search } from 'lucide-react'
import type { LibraryRowSelection } from '../useRowSelection'

interface LibraryToolbarProps {
  query: string
  onQueryChange: (value: string) => void
  searchLabel: string
  placeholder?: string
  children?: ReactNode
  selection?: {
    summary: (selection: LibraryRowSelection) => ReactNode
    actions: (selection: LibraryRowSelection) => ReactNode
    state: LibraryRowSelection
  }
}

export default function LibraryToolbar({ query, onQueryChange, searchLabel, placeholder, children, selection }: LibraryToolbarProps) {
  return (
    <div className="library-toolbar">
      <div className="library-search">
        <Search size={17} />
        <input
          type="search"
          value={query}
          placeholder={placeholder}
          aria-label={searchLabel}
          onChange={event => onQueryChange(event.target.value)}
        />
      </div>
      {children}
      {selection && selection.state.selectedCount > 0 && (
        <div className="library-selection-toolbar">
          <span>{selection.summary(selection.state)}</span>
          <div className="library-selection-actions">{selection.actions(selection.state)}</div>
        </div>
      )}
    </div>
  )
}
