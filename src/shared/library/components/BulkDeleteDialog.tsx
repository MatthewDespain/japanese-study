import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AlertTriangle, Trash2, X } from 'lucide-react'

interface Props {
  contentName: string
  countLabel: string
  singular: string
  plural: string
  summary?: { entries:number; flashcards:number; memberships:number; reviewRecords:number }
  items: readonly { id:string; primary:ReactNode; secondary:ReactNode }[] | null
  hidden: number
  previewError?: string
  error?: string
  stale?: boolean
  blocked?: boolean
  loading?: boolean
  busy?: boolean
  canDelete: boolean
  onAcceptPreview?: () => void
  onConfirm: () => void
  onClose: () => void
}

const PAGE_SIZE=20
/** Shared destructive-entry preview; feature adapters own revision checks and commits. */
export default function BulkDeleteDialog({contentName,countLabel,singular,plural,summary,items,hidden,previewError,error,stale,blocked,loading,busy,canDelete,onAcceptPreview,onConfirm,onClose}:Props) {
  const dialogRef=useRef<HTMLDialogElement>(null)
  const cancelRef=useRef<HTMLButtonElement>(null)
  const [page,setPage]=useState(0)
  const pageCount=Math.max(1,Math.ceil((items?.length??0)/PAGE_SIZE))
  const currentPage=Math.min(page,pageCount-1)
  useEffect(()=>{
    const dialog=dialogRef.current
    if(dialog&&!dialog.open){dialog.showModal();cancelRef.current?.focus()}
    return ()=>{if(dialog?.open)dialog.close()}
  },[])
  function handleClose(){if(!busy)onClose()}
  return (
    <dialog ref={dialogRef} className="study-dialog bulk-delete-dialog"
      aria-labelledby="bulk-delete-title" aria-describedby="bulk-delete-warning"
      onCancel={event => { event.preventDefault(); handleClose() }}>
      <header className="study-dialog-header">
        <div>
          <h2 id="bulk-delete-title">Delete selected {contentName}</h2>
          <p>Review the selected {plural} and associated study data.</p>
        </div>
        <button type="button" className="icon-button" aria-label="Close deletion dialog" disabled={busy} onClick={handleClose}><X size={20} /></button>
      </header>
      <div className="bulk-delete-body">
        <div className="bulk-delete-warning" id="bulk-delete-warning">
          <AlertTriangle size={22} aria-hidden="true" />
          <div><strong>This action cannot be undone.</strong><p>Selected {contentName}, flashcards, and review history will be permanently deleted. Folders and unselected {contentName} will remain.</p></div>
        </div>
        {summary && <section aria-label="Deletion summary" className="bulk-delete-stats">
          {([
            [countLabel, summary.entries], ['Flashcards', summary.flashcards],
            ['Folder memberships', summary.memberships], ['Review records', summary.reviewRecords]
          ] as const).map(([label, value]) => <div key={label}><strong>{value.toLocaleString()}</strong><span>{label}</span></div>)}
        </section>}
        {items && <section className="bulk-delete-list-section">
          <h3>Selected {contentName}</h3>
          {hidden > 0 && <p className="bulk-delete-hidden">Includes selected {contentName} outside the current view.</p>}
          {items.length === 0 ? <p>No {contentName} selected.</p> : <>
            <ul className="bulk-delete-list">
              {items.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(item => <li key={item.id}>
                <span className="bulk-delete-japanese">{item.primary}</span>
                <span>{item.secondary}</span>
              </li>)}
            </ul>
            {pageCount > 1 && <div className="bulk-delete-pagination">
              <span>Showing {currentPage * PAGE_SIZE + 1}–{Math.min((currentPage + 1) * PAGE_SIZE, items.length)} of {items.length.toLocaleString()}</span>
              <div><button type="button" className="secondary-button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
                <button type="button" className="secondary-button" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</button></div>
            </div>}
          </>}
        </section>}
        {loading && <p role="status">Preparing deletion preview…</p>}
        {previewError && <div className="error-notice" role="alert">{previewError}</div>}
        {error && <div className="error-notice" role="alert">{error}</div>}
        {stale && !blocked && <div className="bulk-delete-warning" role="alert"><div>
          <strong>The deletion preview has changed.</strong><p>Review the updated counts and {contentName} before confirming.</p>
          {onAcceptPreview ? <button type="button" className="secondary-button" onClick={onAcceptPreview}>Accept updated preview</button> : <p>Close and reopen this dialog to review the latest selection.</p>}
        </div></div>}
        {blocked && <div className="bulk-delete-warning" role="alert"><div><strong>Further bulk operations are blocked.</strong><p>Close this dialog, reload the website, and inspect your saved {contentName} and memberships before retrying.</p></div></div>}
      </div>
      <footer className="study-dialog-footer">
        <p className="vocab-footer-note">{(summary?.entries ?? 0).toLocaleString()} {summary?.entries === 1 ? singular : plural} to delete</p>
        <div className="study-dialog-actions">
          <button ref={cancelRef} type="button" className="secondary-button" disabled={busy} onClick={handleClose}>{blocked ? 'Close' : 'Cancel'}</button>
          <button type="button" className="bulk-delete-confirm" disabled={!canDelete || busy} onClick={onConfirm}>
            <Trash2 size={16} aria-hidden="true" /> Delete {(summary?.entries ?? 0).toLocaleString()} {summary?.entries === 1 ? singular : plural}
          </button>
        </div>
      </footer>
    </dialog>
  )
}
