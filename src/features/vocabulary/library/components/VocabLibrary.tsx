import { useEffect, useState } from 'react'
import type { MouseEvent } from 'react'
import { Plus, Upload } from 'lucide-react'
import { useFolderNotice } from '../../../../shared/folders/useFolderNotice'
import FolderDialog from '../../../../shared/folders/components/FolderDialog'
import LibraryLayout from '../../../../shared/library/components/LibraryLayout'
import VocabularyLibraryResults from './VocabularyLibraryResults'
import LibraryRowHeight from '../../../../shared/library/components/LibraryRowHeight'
import LibrarySortControls from '../../../../shared/library/components/LibrarySortControls'
import LibraryToolbar from '../../../../shared/library/components/LibraryToolbar'
import { useVocabularyLibraryView } from '../hooks/useVocabularyLibraryView'
import VocabForm from './VocabForm'
import VocabularyStudyProgress from './VocabularyStudyProgress'
import type { CardManagementActions } from '../../../../shared/study/components/StudyProgressDialog'
import PartOfSpeechPicker from './PartOfSpeechPicker'
import VocabBulkDeleteDialog from './VocabBulkDeleteDialog'
import VocabularyFolderPane from './VocabularyFolderPane'
import VocabImportDialog from '../../import/components/VocabImportDialog'
import VocabularyContextMenu from './VocabularyContextMenu'
import VocabularyFolderStorageStatus from './VocabularyFolderStorageStatus'
import { useFolders } from '../../folders/hooks/useFolders'
import type { VocabularyFolderView } from '../../folders/hooks/useVocabularyFolderView'
import { useVocabularyBulkDeletion } from '../hooks/useVocabularyBulkDeletion'
import { useVocabularyContextMenu } from '../hooks/useVocabularyContextMenu'
import { useVocabularyEntryDialogs } from '../hooks/useVocabularyEntryDialogs'
import { useVocabularyFolderDrag } from '../hooks/useVocabularyFolderDrag'
import type { VocabularyCard, VocabularyWord } from '../../types/vocab'
import type { BulkAssignmentOperations } from '../../folders/types/bulkFolderAssignment'
import type { BulkImportOperations } from '../../import/utils/vocabImportBatch'
import type { BulkDeletionOperations } from '../../types/bulkVocabularyDeletion'
import type { VocabularyEntryWrites } from '../utils/saveVocabularyEntry'

interface VocabLibraryProps extends CardManagementActions {
  folderView: VocabularyFolderView
  words: VocabularyWord[]
  cards: VocabularyCard[]
  getCurrentVocabularySnapshot: () => { words: readonly VocabularyWord[]; cards: readonly VocabularyCard[] }
  getCurrentWords: () => readonly VocabularyWord[]
  onDeleteWords: BulkDeletionOperations['deleteWords']
  onAdd: VocabularyEntryWrites['addWord']
  onAddWords: BulkImportOperations['addWords']
  onUpdate: VocabularyEntryWrites['updateWord']
  onUpdateAcademicAssignments: BulkAssignmentOperations['updateAcademicAssignments']
  canRepairMemberships: boolean
  bulkManagementBlocked: boolean
  onBulkManagementBlocked: () => void
}

export default function VocabLibrary({
  folderView, words, cards, getCurrentVocabularySnapshot, getCurrentWords, onDeleteWords, onAdd, onAddWords, onUpdate,
  onUpdateAcademicAssignments, canRepairMemberships, bulkManagementBlocked, onBulkManagementBlocked, onFlag, onSuspend, onReset
}: VocabLibraryProps) {
  const [progressId, setProgressId] = useState<string | null>(null)
  const progressWord = words.find(word => word.id === progressId)
  const [rowHeight, setRowHeight] = useState(72)
  const [notice, publishNotice] = useFolderNotice()
  const folders = useFolders()
  const view = useVocabularyLibraryView(words, cards, folders, folderView.selection)
  const canManage = canRepairMemberships && !folders.error && !bulkManagementBlocked
  const context = useVocabularyContextMenu(view.selection)
  const entryDialogs = useVocabularyEntryDialogs({
    words, folders, currentFolderId: view.folderSelection.currentFolderId,
    addWord: onAdd, addWords: onAddWords, updateWord: onUpdate, onNotice: publishNotice
  })
  const deletion = useVocabularyBulkDeletion({
    selection: view.selection, pageWords: view.pagination.pageEntries, folders, canManage,
    blocked: bulkManagementBlocked, onBlocked: onBulkManagementBlocked,
    getCurrentWords, getCurrentVocabularySnapshot, deleteWords: onDeleteWords
  })
  const drag = useVocabularyFolderDrag({
    enabled: canManage, selection: view.selection, folders, getCurrentWords,
    updateAcademicAssignments: onUpdateAcademicAssignments,
    onDragStart: () => context.close(false), onNotice: publishNotice, onBlocked: onBulkManagementBlocked
  })
  const dialogOpen = Boolean(entryDialogs.form || entryDialogs.importDialog || deletion.review || drag.confirmation || progressWord)
  const { menu, close: closeMenu } = context
  const { selectedCount, clearSelection } = view.selection

  // Capture Escape even when a toolbar field or dropdown consumes the event.
  // Modal dialogs and IME composition keep their own Escape behavior.
  useEffect(() => {
    function onEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229 || dialogOpen ||
          document.querySelector('dialog[open], [aria-modal="true"]')) return
      if (!selectedCount && !menu) return
      clearSelection()
      if (menu) closeMenu(false)
      const focused = document.activeElement
      if (focused instanceof HTMLElement && focused.matches('.library-table, .library-table tbody tr[data-entry-id]')) {
        event.preventDefault()
        focused.blur()
      }
    }
    window.addEventListener('keydown', onEscape, true)
    return () => window.removeEventListener('keydown', onEscape, true)
  }, [dialogOpen, selectedCount, clearSelection, menu, closeMenu])

  function editFromTableCell(word: VocabularyWord, event: MouseEvent<HTMLTableRowElement>) {
    if (!(event.target instanceof Element) || !event.target.closest('[data-vocab-edit-cell]')) return false
    context.close(false)
    entryDialogs.edit(word)
    return true
  }

  return (
    <section className="vocab-library">
      <div className="vocab-section-header">
        <div>
          <h2>Vocabulary Library</h2>
          <p>Manage your vocabulary and study materials.</p>
        </div>
        <div className="vocab-library-actions vocab-library-header-actions">
          <LibraryRowHeight id="vocab-row-height" value={rowHeight} onChange={setRowHeight} />
          <button type="button" className="secondary-button" disabled={!canRepairMemberships} onClick={entryDialogs.openImport}>
            <Upload size={16} />
            Import
          </button>
          <button type="button" className="primary-button" disabled={!canRepairMemberships} onClick={entryDialogs.add}>
            <Plus size={17} />
            Add word
          </button>
        </div>
      </div>

      <VocabularyFolderStorageStatus
        words={words}
        getCurrentWords={getCurrentWords}
        folders={folders}
        canRepairMemberships={canRepairMemberships}
        blocked={bulkManagementBlocked}
      />
      {notice && (
        <div key={notice.sequence} className={notice.error ? 'error-notice' : 'folder-notice'} role={notice.error ? 'alert' : 'status'}>
          {notice.text}
        </div>
      )}
      {drag.count > 0 && (
        <div className="vocab-drag-announcement" role="status">Dragging {drag.count} word(s). Drop on a folder to assign.</div>
      )}
      <LibraryLayout
        folderPaneId="vocab-folder-pane"
        rowHeight={rowHeight}
        folderPane={
          <VocabularyFolderPane
            folders={folders}
            selection={view.folderSelection}
            expansionStorage={folderView.expansionStorage}
            entryDrop={drag.entryDrop}
            folderDragEnabled={canManage && drag.count === 0 && !dialogOpen}
            onNotice={publishNotice}
            onFilterChange={view.resetPage}
          />
        }
      >
        <LibraryToolbar
          query={view.search}
          searchLabel="Search vocabulary"
          placeholder="Search Japanese, romaji, or English..."
          onQueryChange={view.changeSearch}
        >
          <div className="vocab-pos-filter">
            <PartOfSpeechPicker value={view.partFilter} onChange={view.changePartFilter}
              placeholder="All parts of speech" label="Filter by part of speech" />
          </div>
          <LibrarySortControls sort={view.sort} onChange={view.changeSort} onReverse={view.reverseSort}
            flaggedOnly={view.flaggedOnly} onFlaggedOnly={view.changeFlaggedOnly}
            options={[
              { value: 'japanese', label: 'Alphabetical (Japanese)' },
              { value: 'meaning', label: 'Alphabetical (English)' },
              { value: 'createdAt', label: 'Date added' },
              { value: 'nextReview', label: 'Next review' },
              { value: 'interval', label: 'Current interval' },
              { value: 'folders', label: 'Folders' }
            ]} />
          {view.hasFilters && <button type="button" className="secondary-button" onClick={view.clearFilters}>Clear filters</button>}
        </LibraryToolbar>
        <VocabularyLibraryResults
          view={view}
          drag={drag}
          onActivate={editFromTableCell}
          onEntryMenu={(row, id, x, y) => {
            if (drag.count === 0 && !dialogOpen) context.open(row, id, x, y)
          }}
          onDeleteSelection={deletion.canReviewSelection && drag.count === 0 && !dialogOpen ? deletion.openSelection : undefined}
          onPageChange={() => context.close(false)}
          onOpenImport={entryDialogs.openImport}
          onAdd={entryDialogs.add}
        />
      </LibraryLayout>

      {entryDialogs.form && <VocabForm key={entryDialogs.form.word?.id ?? 'add-vocabulary'} {...entryDialogs.form} />}
      {menu && (
        <VocabularyContextMenu
          key={menu.wordId}
          x={menu.x} y={menu.y} count={menu.ids.length}
          canManage={canManage && !dialogOpen}
          onClose={context.close}
          onEdit={() => {
            const word = words.find(item => item.id === menu.wordId)
            if (word && menu.ids.length === 1) entryDialogs.edit(word)
          }}
          onProgress={() => { if (menu.ids.length === 1) setProgressId(menu.wordId) }}
          onSelectAll={view.selection.selectAllVisible}
          onClear={view.selection.clearSelection}
          onDelete={() => deletion.openContextSelection(menu.ids)}
        />
      )}
      {progressWord && <VocabularyStudyProgress word={progressWord} cards={cards} onFlag={onFlag} onSuspend={onSuspend} onReset={onReset} onClose={() => setProgressId(null)} />}
      {deletion.review && (
        <VocabBulkDeleteDialog
          selectedIds={deletion.review.ids}
          hiddenSelectedCount={deletion.review.hiddenCount}
          words={words}
          cards={cards}
          nodes={folders.nodes}
          memberships={folders.memberships}
          onDelete={deletion.confirm}
          onBlocked={onBulkManagementBlocked}
          onClose={deletion.close}
        />
      )}
      {drag.confirmation && (
        <FolderDialog title="Move to Custom Content" description="Clear explicit folder assignments for the selected vocabulary." onClose={drag.cancelConfirmation}>
          <div className="folder-dialog-content">
            <p>This will clear academic and custom folder assignments for {drag.confirmation.ids.length} selected word(s).</p>
            <p>Vocabulary entries, flashcards, and review history will be preserved.</p>
          </div>
          <footer className="folder-dialog-footer">
            <button type="button" className="secondary-button" autoFocus onClick={drag.cancelConfirmation}>Cancel</button>
            <button type="button" className="primary-button" disabled={!canManage} onClick={drag.confirmAssignment}>Move to Custom Content</button>
          </footer>
        </FolderDialog>
      )}
      {entryDialogs.importDialog && <VocabImportDialog {...entryDialogs.importDialog} />}
    </section>
  )
}
