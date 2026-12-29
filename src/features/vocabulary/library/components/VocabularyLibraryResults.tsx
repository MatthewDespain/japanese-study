import { Languages, Plus, Upload, ChevronDown, ChevronRight } from 'lucide-react'
import LibraryPagination from '../../../../shared/library/components/LibraryPagination'
import LibraryResults from '../../../../shared/library/components/LibraryResults'
import LibraryTable from '../../../../shared/library/components/LibraryTable'
import { useId, useState } from 'react'
import type { MouseEvent } from 'react'
import type { VocabularySortField } from './vocabularyColumns'
import NotesPanel from '../../../../shared/library/notes/NotesPanel'
import type { VocabularyWord } from '../../types/vocab'
import type { useVocabularyFolderDrag } from '../hooks/useVocabularyFolderDrag'
import type { useVocabularyLibraryView } from '../hooks/useVocabularyLibraryView'

interface Props {
  view: ReturnType<typeof useVocabularyLibraryView>
  drag: ReturnType<typeof useVocabularyFolderDrag>
  onActivate: (word: VocabularyWord, event: MouseEvent<HTMLTableRowElement>) => boolean
  onEntryMenu: (row: HTMLTableRowElement, id: string, x: number, y: number) => void
  onDeleteSelection?: () => void
  onPageChange: () => void
  onOpenImport: () => void
  onAdd: () => void
}

export default function VocabularyLibraryResults({
  view, drag, onActivate, onEntryMenu, onDeleteSelection, onPageChange, onOpenImport, onAdd
}: Props) {
  const { columns, sort, selection, pagination, totalCount, matchingCount, toggleColumnSort, clearFilters } = view
  const { page, pageCount, pageSize, firstIndex, pageEntries, setPage, setPageSize } = pagination
  const [expanded,setExpanded]=useState<ReadonlySet<string>>(()=>new Set())
  const prefix=useId()
  const expandedId=(word:VocabularyWord)=>prefix+'-notes-'+word.id
  const shown = pageEntries.length ? `${firstIndex + 1}–${firstIndex + pageEntries.length}` : '0'

  return (
    <LibraryResults
      onClearSelection={selection.clearSelection}
      table={matchingCount > 0 ? (
        <LibraryTable<VocabularyWord,VocabularySortField|'expand'>
          entries={pageEntries}
          columns={[...columns,{id:'expand',label:'',cellProps:{className:'vocab-expand-cell'},render:word=><button type="button" className="icon-button vocab-expand" aria-expanded={expanded.has(word.id)} aria-controls={expanded.has(word.id)?expandedId(word):undefined} aria-label={(expanded.has(word.id)?'Collapse ':'Expand ')+word.japanese} onClick={()=>setExpanded(old=>{const next=new Set(old);if(next.has(word.id))next.delete(word.id);else next.add(word.id);return next})}>{expanded.has(word.id)?<ChevronDown size={17}/>:<ChevronRight size={17}/>}</button>}]}
          sort={sort}
          onSort={field=>{if(field!=='expand')toggleColumnSort(field)}}
          minWidth={800}
          clearFilters={{column:'expand',active:view.hasFilters,onClear:clearFilters}}
          label="Vocabulary. Click a row to select; Control or Command to toggle; Shift for a range; Shift F10 for actions; Delete to review deletion."
          selection={selection}
          getEntryId={word => word.id}
          getRowLabel={(word, selected) => word.japanese + ', ' + word.meaning + (selected ? ', selected' : '')}
          getRowDragProps={drag.getRowDragProps}
          onEntryActivate={onActivate}
          onEntryMenu={onEntryMenu}
          onDeleteSelection={onDeleteSelection}
          renderExpandedRow={word=>expanded.has(word.id)?<NotesPanel notes={word.notes}/>:null}
          getExpandedRowId={expandedId}
        />
      ) : null}
      emptyState={(
        <>
          <Languages size={40} />
          {totalCount === 0 ? (
            <>
              <h3>Your vocabulary library is empty</h3>
              <p>Add your first word or import a vocabulary list to begin studying.</p>
              <div className="library-actions">
                {view.hasFilters&&<button type="button" className="secondary-button" onClick={clearFilters}>Clear Filters</button>}
                <button type="button" className="secondary-button" onClick={onOpenImport}>
                  <Upload size={16} />
                  Import vocabulary
                </button>
                <button type="button" className="primary-button" onClick={onAdd}>
                  <Plus size={16} />
                  Add your first word
                </button>
              </div>
            </>
          ) : (
            <>
              <h3>No matching vocabulary</h3>
              <p>Try adjusting your search or filters.</p>
              <button type="button" className="secondary-button" onClick={clearFilters}>Clear Filters</button>
            </>
          )}
        </>
      )}
      footer={(
        <>
          <span onClick={selection.clearSelection}>
            Showing {shown} of {totalCount} {totalCount === 1 ? 'word' : 'words'}
            {matchingCount !== totalCount && ' (' + matchingCount + ' matching)'}
          </span>
          <LibraryPagination
            label="Vocabulary pagination"
            pageSizeLabel="Words per page"
            page={page}
            pageCount={pageCount}
            pageSize={pageSize}
            disabled={drag.count > 0}
            onPageChange={next => { onPageChange(); setPage(next) }}
            onPageSizeChange={next => { onPageChange(); setPageSize(next) }}
          />
        </>
      )}
    />
  )
}
