import { interfaceScale } from '../../settings/appearance/appearanceRuntime'
import { Fragment, useEffect, useRef } from 'react'
import type { ComponentPropsWithoutRef, KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { getLibraryAriaSort } from '../view'
import type { LibrarySort } from '../view'
import type { LibraryRowSelection } from '../useRowSelection'
import { clippedDragEdgeSpeed } from '../../folders/folderDragAssist'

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
  // A captured pointer prevents native HTML drag-and-drop from competing
  // with Ctrl-drag selection. A short click retains normal Ctrl-toggle.
  const sweep=useRef<{pointer:number;x:number;y:number;start:string;last:string;moved:boolean;row:HTMLTableRowElement;frame:number;lastFrame:number;remainder:number;scroller:HTMLElement|null}|null>(null)
  const suppressClick=useRef(false)
  useEffect(()=>{
    const cancel=()=>{
      const active=sweep.current
      sweep.current=null
      if(!active)return
      cancelAnimationFrame(active.frame)
      if(active.row.hasPointerCapture(active.pointer))active.row.releasePointerCapture(active.pointer)
    }
    window.addEventListener('blur',cancel)
    return ()=>{ window.removeEventListener('blur',cancel);cancel() }
  },[])
  function startSweep(event:PointerEvent<HTMLTableRowElement>,id:string){
    suppressClick.current=false
    if(event.pointerType!=='mouse'||event.button!==0||(!event.ctrlKey&&!event.metaKey)||event.shiftKey||
      (event.target instanceof Element&&event.target.closest(INTERACTIVE_SELECTOR)))return
    event.preventDefault()
    const row=event.currentTarget
    // Keep keyboard commands available, but do not focus the first row.
    // Programmatic row focus can produce an outline during mouse selection.
    const table=row.closest('table')
    table?.setAttribute('data-sweep-focus','')
    table?.focus({preventScroll:true})
    sweep.current={pointer:event.pointerId,x:event.clientX,y:event.clientY,start:id,last:id,moved:false,row,frame:0,lastFrame:0,remainder:0,scroller:null}
    row.setPointerCapture(event.pointerId)
  }
  function selectAtPointer(active:NonNullable<typeof sweep.current>,x:number,y:number){
    const row=document.elementFromPoint(x,y)?.closest<HTMLTableRowElement>(ROW_SELECTOR)
    const id=row?.dataset.entryId
    if(row?.closest('table')===active.row.closest('table')&&id&&id!==active.last){
      selection.sweepRows(active.last,id)
      active.last=id
    }
  }
  function scrollSweep(now:number){
    const active=sweep.current
    if(!active?.moved)return
    const table=active.row.closest('table')
    if(!table?.isConnected)return
    const containers:HTMLElement[]=[]
    const page=document.scrollingElement
    for(let el:HTMLElement|null=table.parentElement;el&&el!==page;el=el.parentElement){
      if(/(auto|scroll|overlay)/.test(getComputedStyle(el).overflowY)&&el.scrollHeight>el.clientHeight)containers.push(el)
    }
    if(page instanceof HTMLElement)containers.push(page)
    const rect=table.getBoundingClientRect()
    const top=Math.max(0,rect.top,...containers.filter(el=>el!==page).map(el=>el.getBoundingClientRect().top+el.clientTop*interfaceScale()))
    const bottom=Math.min(window.innerHeight,rect.bottom,...containers.filter(el=>el!==page).map(el=>el.getBoundingClientRect().top+(el.clientTop+el.clientHeight)*interfaceScale()))
    const x=active.x
    const inside=x>=Math.max(0,rect.left)&&x<Math.min(window.innerWidth,rect.right)
    // Unlike native folder dragging, captured pointers may report coordinates
    // outside the viewport. Clamp them to the edge for continuous scrolling.
    const y=Math.max(top,Math.min(bottom,active.y))
    const speed=inside?clippedDragEdgeSpeed(y,top,bottom,rect.top,rect.bottom):0
    const dt=active.lastFrame?Math.min(now-active.lastFrame,50)/1000:0
    active.lastFrame=now
    const scroller=speed===0?null:containers.find(el=>speed<0?el.scrollTop>0:el.scrollTop<el.scrollHeight-el.clientHeight-1)??null
    if(scroller!==active.scroller||speed*active.remainder<0)active.remainder=0
    active.scroller=scroller
    if(scroller){
      active.remainder+=speed*dt
      const pixels=Math.trunc(active.remainder)
      active.remainder-=pixels
      if(pixels)scroller.scrollTop+=pixels
    }
    if(inside&&bottom>top)selectAtPointer(active,x,Math.max(top+1,Math.min(bottom-1,active.y)))
    active.frame=requestAnimationFrame(scrollSweep)
  }
  function moveSweep(event:PointerEvent<HTMLTableRowElement>){
    const active=sweep.current
    if(!active||active.pointer!==event.pointerId)return
    if(!active.moved){
      if(Math.hypot(event.clientX-active.x,event.clientY-active.y)<4)return
      active.moved=true
      selection.sweepRows(active.start,active.start)
      active.frame=requestAnimationFrame(scrollSweep)
    }
    active.x=event.clientX
    active.y=event.clientY
    selectAtPointer(active,active.x,active.y)
  }
  function finishSweep(event:PointerEvent<HTMLTableRowElement>,cancelled=false){
    const active=sweep.current
    if(!active||active.pointer!==event.pointerId)return
    sweep.current=null
    cancelAnimationFrame(active.frame)
    if(!cancelled&&!active.moved)selection.selectRow(active.start,true,false)
    suppressClick.current=true
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTableElement>) {
    if (event.defaultPrevented) return
    const target = event.target
    if (!(target instanceof HTMLElement)) return
    if (target !== event.currentTarget && !target.matches(ROW_SELECTOR)) return
    if(!['Control','Meta','Shift','Alt'].includes(event.key))event.currentTarget.removeAttribute('data-sweep-focus')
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
    // A normal text-selection drag may end in a click; do not open an
    // editor or select/focus the row while the browser has highlighted text.
    const textSelection=event.currentTarget.ownerDocument.getSelection()
    if(textSelection&&!textSelection.isCollapsed&&textSelection.rangeCount>0&&
      textSelection.getRangeAt(0).intersectsNode(event.currentTarget))return
    const additive = event.ctrlKey || event.metaKey
    if (!additive && !event.shiftKey && onEntryActivate?.(entry, event)) return
    event.currentTarget.focus({ preventScroll: true })
    selection.selectRow(id, additive, event.shiftKey)
  }

  return (
    <div className="library-table-scroll" onClick={event => {
      if (event.target === event.currentTarget) selection.clearSelection()
    }}>
      <table className="library-table" tabIndex={0} aria-label={label} style={{ minWidth }} onKeyDown={handleKeyDown} onBlur={event=>{if(event.target===event.currentTarget)event.currentTarget.removeAttribute('data-sweep-focus')}}>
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
                onPointerDown={event=>startSweep(event,id)}
                onPointerMove={moveSweep}
                onPointerUp={event=>{moveSweep(event);finishSweep(event)}}
                onPointerCancel={event=>finishSweep(event,true)}
                onLostPointerCapture={event=>finishSweep(event,true)}
                onDragStart={event=>{if(sweep.current){event.preventDefault();return}getRowDragProps?.(entry)?.onDragStart?.(event)}}
                onClickCapture={event=>{if(suppressClick.current&&event.detail>0){suppressClick.current=false;event.preventDefault();event.stopPropagation()}}}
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
