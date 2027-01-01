import { ArrowDown, ArrowUp, ChevronDown } from 'lucide-react'
import type { LibrarySort } from '../view'

interface Props<Field extends string> {
  sort: LibrarySort<Field>
  options: readonly { value: Field; label: string }[]
  onChange: (field: Field) => void
  onReverse: () => void
}

export default function LibrarySortControls<Field extends string>({ sort, options, onChange, onReverse }: Props<Field>) {
  const Icon = sort.direction === 'asc' ? ArrowUp : ArrowDown
  return <div className="library-sort-controls">
    <div className="library-sort-select">
    <select aria-label="Sort by" value={sort.field} onChange={event => {
      const option = options.find(item => item.value === event.target.value)
      if (option) onChange(option.value)
    }}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    <ChevronDown className="library-sort-chevron" size={15} aria-hidden="true" />
    </div>
    <button type="button" className="secondary-button" aria-label={`Sort ${sort.direction === 'asc' ? 'descending' : 'ascending'}`} title={`Current order: ${sort.direction === 'asc' ? 'ascending' : 'descending'}`} onClick={onReverse}><Icon size={16} /></button>
  </div>
}
