import { Fragment } from 'react'
import type { ComponentPropsWithoutRef, KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { getLibraryAriaSort } from '../view'
import type { LibrarySort } from '../view'
import type { LibraryRowSelection } from '../useRowSelection'

export interface LibraryColumn<Entry, Field extends string> {
  id: Field
  label: string
  compare?: (first: Entry, second: Entry) => number
  render: (entry: Entry) => ReactNode
  cellProps?: Pick<ComponentPropsWithoutRef<'td'>, 'className' | 'title' | 'style'> & Record<`data-${string}`, string>
}

interface LibraryTableProps<Entry, Field extends string> {
  entries: readonly Entry[]
  columns: readonly LibraryColumn<Entry, Field>[]
  sort: LibrarySort<Field>
  onSort: (field: Field) => void
  label: string
  minWidth?: number
  clearFilters?: { column: Field; active: boolean; onClear: () => void }
  selection: LibraryRowSelection
  getEntryId: (entry: Entry) => string
  getRowLabel: (entry: Entry, selected: boolean) => string
  getRowDragProps?: (entry: Entry) => Pick<ComponentPropsWithoutRef<'tr'>, 'draggable' | 'onDragStart' | 'onDragEnd'>
  onEntryActivate?: (entry: Entry, event: MouseEvent<HTMLTableRowElement>) => boolean
  onEntryMenu?: (row: HTMLTableRowElement, id: string, x: number, y: number) => void
  onDeleteSelection?: () => void
  renderExpandedRow?: (entry: Entry) => ReactNode | null
  getExpandedRowId?: (entry: Entry) => string
}

const ROW_SELECTOR = 'tbody tr[data-entry-id]'
const INTERACTIVE_SELECTOR = 'button, input, a, summary, select, textarea, [role="button"]'

export default function LibraryTable<Entry, Field extends string>({
  entries, columns, sort, onSort, label, minWidth, clearFilters, selection, getEntryId, getRowLabel,
  getRowDragProps, onEntryActivate, onEntryMenu, onDeleteSelection, renderExpandedRow, getExpandedRowId
}: LibraryTableProps<Entry, Field>) {
  function handleKeyDown(event: KeyboardEvent<HTMLTableElement>) {
    if (event.defaultPrevented) return
    const target = event.target
    if (!(target instanceof HTMLElement)) return
    if (target !== event.currentTarget && !target.matches(ROW_SELECTOR)) return
    const id = target.dataset.entryId
    const additive = event.ctrlKey || event.metaKey

    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      if (!(target instanceof HTMLTableRowElement) || !id || !onEntryMenu) return
      event.preventDefault()
      const rect = target.getBoundingClientRect()
      onEntryMenu(target, id, rect.left + 16, rect.top + 16)
    } else if (event.key === 'Delete' && !event.repeat && onDeleteSelection) {
      event.preventDefault()
      onDeleteSelection()
    } else if (additive && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      selection.selectAllVisible()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      selection.clearSelection()
      target.blur()
    } else if (id && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault()
      selection.selectRow(id, additive, event.shiftKey)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const rows = Array.from(event.currentTarget.querySelectorAll<HTMLTableRowElement>(ROW_SELECTOR))
      const index = rows.findIndex(row => row === target)
      const next = rows[index < 0 ? 0 : index + (event.key === 'ArrowDown' ? 1 : -1)]
      if (!next) return
      event.preventDefault()
      next.focus()
      if (event.shiftKey && next.dataset.entryId) selection.selectRow(next.dataset.entryId, additive, true)
    }
  }

  function handleRowClick(event: MouseEvent<HTMLTableRowElement>, entry: Entry, id: string) {
    if (event.target instanceof Element && event.target.closest(INTERACTIVE_SELECTOR)) return
    const additive = event.ctrlKey || event.metaKey
    if (!additive && !event.shiftKey && onEntryActivate?.(entry, event)) return
    event.currentTarget.focus({ preventScroll: true })
    selection.selectRow(id, additive, event.shiftKey)
  }

  return (
    <div className="library-table-scroll" onClick={event => {
      if (event.target === event.currentTarget) selection.clearSelection()
    }}>
      <table className="library-table" tabIndex={0} aria-label={label} style={{ minWidth }} onKeyDown={handleKeyDown}>
        <thead>
          <tr>
            {columns.map(column => {
              const ariaSort = column.compare ? getLibraryAriaSort(sort, column.id) : undefined
              const SortIcon = ariaSort === 'ascending' ? ArrowUp : ariaSort === 'descending' ? ArrowDown : ArrowUpDown
              const heading = column.compare ? <button type="button" className="table-sort-button" onClick={() => onSort(column.id)}>
                {column.label}<SortIcon size={13}/>
              </button> : column.label
              return (
                <th key={column.id} scope="col" aria-sort={ariaSort}>
                  {clearFilters?.column === column.id ? <div className={'library-column-heading-with-action'+(!column.label?' library-column-action-only':'')}>
                    {heading}
                    {clearFilters.active && <button type="button" className="secondary-button library-clear-filters" onClick={clearFilters.onClear}>Clear Filters</button>}
                  </div> : heading}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {entries.map(entry => {
            const id = getEntryId(entry)
            const selected = selection.isSelected(id)
            const expanded = renderExpandedRow?.(entry)
            return (
              <Fragment key={id}>
              <tr
                {...getRowDragProps?.(entry)}
                key={id}
                data-entry-id={id}
                data-expanded={expanded != null ? true : undefined}
                tabIndex={0}
                aria-label={getRowLabel(entry, selected)}
                className={selected ? 'library-row-selected' : undefined}
                onClick={event => handleRowClick(event, entry, id)}
                onContextMenu={onEntryMenu && (event => {
                  event.preventDefault()
                  onEntryMenu(event.currentTarget, id, event.clientX, event.clientY)
                })}
              >
                {columns.map(column => <td key={column.id} {...column.cellProps}>{column.render(entry)}</td>)}
              </tr>
              {expanded != null && <tr className="library-expanded-row" id={getExpandedRowId?.(entry)}><td colSpan={columns.length}>{expanded}</td></tr>}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
