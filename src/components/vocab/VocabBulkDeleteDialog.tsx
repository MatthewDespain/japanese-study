import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Trash2, X } from 'lucide-react'
import type { VocabularyWord, VocabularyCard } from '../../types/vocab'
import type { FolderNode, FolderMembership } from '../../types/folder'
import type { BulkDeletionPlan, BulkDeletionResult } from '../../types/bulkVocabularyDeletion'
import { planBulkDeletion, sameDeletionPlan } from '../../utils/bulkVocabularyDeletion'
import FuriganaText from './FuriganaText'
import '../../styles/vocabBulkDelete.css'

interface VocabBulkDeleteDialogProps {
  selectedIds: readonly string[]
  hiddenSelectedCount: number
  words: VocabularyWord[]
  cards: VocabularyCard[]
  nodes: FolderNode[]
  memberships: FolderMembership[]
  onDelete: (reviewedPlan: BulkDeletionPlan) => BulkDeletionResult
  onBlocked: () => void
  onClose: () => void
}

const PAGE_SIZE = 20

export default function VocabBulkDeleteDialog({
  selectedIds, hiddenSelectedCount, words, cards, nodes, memberships,
  onDelete, onBlocked, onClose
}: VocabBulkDeleteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const submittingRef = useRef(false)
  const [error, setError] = useState('')
  const [blocked, setBlocked] = useState(false)
  const [page, setPage] = useState(0)
  const preview = useMemo((): { plan: BulkDeletionPlan | null; error: string } => {
    try {
      return { plan: planBulkDeletion({ selectedIds, words, cards, nodes, memberships }), error: '' }
    } catch (cause) {
      return { plan: null, error: cause instanceof Error ? cause.message : 'Unable to prepare deletion.' }
    }
  }, [selectedIds, words, cards, nodes, memberships])
  // Freeze the reviewed snapshot. A changed selection or history requires explicit review.
  const [reviewedPlan, setReviewedPlan] = useState(preview.plan)
  const stale = Boolean(preview.plan && (!reviewedPlan || !sameDeletionPlan(preview.plan, reviewedPlan)))
  const summary = preview.plan?.summary
  const count = new Set(selectedIds).size
  const hidden = Math.min(count, Math.max(0, hiddenSelectedCount))
  const canDelete = !blocked && !stale && Boolean(summary?.words && reviewedPlan)
  const listedWords = useMemo(() => [...(preview.plan?.words ?? [])].sort((a, b) => a.japanese.localeCompare(b.japanese, 'ja') || a.meaning.localeCompare(b.meaning)), [preview.plan])
  const pageCount = Math.max(1, Math.ceil(listedWords.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
      cancelRef.current?.focus()
    }
    return () => { if (dialog?.open) dialog.close() }
  }, [])

  function handleClose() {
    if (!submittingRef.current) onClose()
  }

  function handleDelete() {
    if (!canDelete || !reviewedPlan || submittingRef.current) return
    submittingRef.current = true
    setError('')
    let result: BulkDeletionResult
    try {
      result = onDelete(reviewedPlan)
    } catch {
      result = { success: false, rollbackFailed: true, error: 'The deletion outcome is uncertain. Reload and inspect storage before retrying.' }
    }
    if (result.success) {
      onClose()
      return
    }
    submittingRef.current = false
    setError(result.error)
    if (result.rollbackFailed) {
      setBlocked(true)
      onBlocked()
    }
  }

  return (
    <dialog ref={dialogRef} className="vocab-modal vocab-bulk-delete-dialog"
      aria-labelledby="bulk-delete-title" aria-describedby="bulk-delete-warning"
      onCancel={event => { event.preventDefault(); handleClose() }}>
      <header className="vocab-modal-header">
        <div>
          <h2 id="bulk-delete-title">Delete selected vocabulary</h2>
          <p>Review the selected words and associated study data.</p>
        </div>
        <button type="button" className="icon-button" aria-label="Close deletion dialog" onClick={handleClose}><X size={20} /></button>
      </header>
      <div className="bulk-delete-body">
        <div className="bulk-delete-warning" id="bulk-delete-warning">
          <AlertTriangle size={22} aria-hidden="true" />
          <div><strong>This action cannot be undone.</strong><p>Selected vocabulary, flashcards, and review history will be permanently deleted. Folders and unselected vocabulary will remain.</p></div>
        </div>
        {summary && <section aria-label="Deletion summary" className="bulk-delete-stats">
          {([
            ['Vocabulary words', summary.words], ['Flashcards', summary.flashcards],
            ['Folder memberships', summary.memberships], ['Review records', summary.reviewRecords]
          ] as const).map(([label, value]) => <div key={label}><strong>{value.toLocaleString()}</strong><span>{label}</span></div>)}
        </section>}
        <section className="bulk-delete-scope">
          <h3>Selection scope</h3>
          <p>{count.toLocaleString()} selected · {(count - hidden).toLocaleString()} visible · {hidden.toLocaleString()} outside current view</p>
          {hidden > 0 && <p className="bulk-delete-hidden">All selected words will be deleted, including those outside the current view.</p>}
        </section>
        {preview.plan && <section className="bulk-delete-list-section">
          <h3>Selected vocabulary</h3>
          {listedWords.length === 0 ? <p>No vocabulary selected.</p> : <>
            <ul className="bulk-delete-list">
              {listedWords.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(word => <li key={word.id}>
                <span className="bulk-delete-japanese"><FuriganaText japanese={word.japanese} furigana={word.furigana} /></span>
                <span>{word.meaning}</span>
              </li>)}
            </ul>
            {pageCount > 1 && <div className="bulk-delete-pagination">
              <span>Showing {currentPage * PAGE_SIZE + 1}–{Math.min((currentPage + 1) * PAGE_SIZE, listedWords.length)} of {listedWords.length.toLocaleString()}</span>
              <div><button type="button" className="secondary-button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
                <button type="button" className="secondary-button" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</button></div>
            </div>}
          </>}
        </section>}
        {preview.error && <div className="vocab-error" role="alert">{preview.error}</div>}
        {error && <div className="vocab-error" role="alert">{error}</div>}
        {stale && !blocked && <div className="bulk-delete-warning" role="alert"><div>
          <strong>The deletion preview has changed.</strong><p>Review the updated counts and vocabulary before confirming.</p>
          <button type="button" className="secondary-button" onClick={() => { setReviewedPlan(preview.plan); setError('') }}>Accept updated preview</button>
        </div></div>}
        {blocked && <div className="bulk-delete-warning" role="alert"><div><strong>Further bulk operations are blocked.</strong><p>Close this dialog, reload the website, and inspect your saved vocabulary and memberships before retrying.</p></div></div>}
      </div>
      <footer className="vocab-modal-footer">
        <p className="vocab-footer-note">{(summary?.words ?? 0).toLocaleString()} {summary?.words === 1 ? 'word' : 'words'} to delete</p>
        <div className="vocab-form-actions">
          <button ref={cancelRef} type="button" className="secondary-button" onClick={handleClose}>{blocked ? 'Close' : 'Cancel'}</button>
          <button type="button" className="bulk-delete-confirm" disabled={!canDelete} onClick={handleDelete}>
            <Trash2 size={16} aria-hidden="true" /> Delete {(summary?.words ?? 0).toLocaleString()} {summary?.words === 1 ? 'word' : 'words'}
          </button>
        </div>
      </footer>
    </dialog>
  )
}
