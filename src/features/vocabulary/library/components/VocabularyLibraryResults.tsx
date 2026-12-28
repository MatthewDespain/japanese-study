import { Languages, Plus, Upload } from 'lucide-react'
import LibraryPagination from '../../../../shared/library/components/LibraryPagination'
import LibraryResults from '../../../../shared/library/components/LibraryResults'
import LibraryTable from '../../../../shared/library/components/LibraryTable'
import type { MouseEvent } from 'react'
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
  const shown = pageEntries.length ? `${firstIndex + 1}–${firstIndex + pageEntries.length}` : '0'

  return (
    <LibraryResults
      onClearSelection={selection.clearSelection}
      table={matchingCount > 0 ? (
        <LibraryTable
          entries={pageEntries}
          columns={columns}
          sort={sort}
          onSort={toggleColumnSort}
          minWidth={800}
          clearFilters={{column:'folders',active:view.hasFilters,onClear:clearFilters}}
          label="Vocabulary. Click a row to select; Control or Command to toggle; Shift for a range; Shift F10 for actions; Delete to review deletion."
          selection={selection}
          getEntryId={word => word.id}
          getRowLabel={(word, selected) => word.japanese + ', ' + word.meaning + (selected ? ', selected' : '')}
          getRowDragProps={drag.getRowDragProps}
          onEntryActivate={onActivate}
          onEntryMenu={onEntryMenu}
          onDeleteSelection={onDeleteSelection}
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
