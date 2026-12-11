import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Trash2, X } from 'lucide-react'
import type { FolderNode, FolderMembership } from '../../../types/folder'
import { getDescendantIds, getFolderPath } from '../../../utils/folderUtils'
import '../../../styles/vocabBulkDelete.css'
import '../../../styles/folderManagementDialog.css'

interface Props {
  selectedIds: readonly string[]
  nodes: FolderNode[]
  memberships: FolderMembership[]
  onDelete: (ids: readonly string[]) => boolean
  onClose: () => void
}

export default function FolderManagementDialog({ selectedIds, nodes, memberships, onDelete, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const [error, setError] = useState('')
  const ids = [...new Set(selectedIds)]
  const valid = ids.length > 0 && ids.every(id => nodes.find(node => node.id === id)?.type === 'custom')
  const affected = new Set(ids.flatMap(id => getDescendantIds(nodes, id)))
  const membershipCount = memberships.filter(m => affected.has(m.folderId)).length
  const canSubmit = valid
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) { dialog.showModal(); cancelRef.current?.focus() }
    return () => { if (dialog?.open) dialog.close() }
  }, [])
  function submit() {
    if (!canSubmit) return
    setError('')
    try {
      const saved = onDelete(ids)
      if (saved) onClose()
      else setError('Unable to save folder changes. Check the folder storage error.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save folder changes.')
    }
  }
  return (
    <dialog ref={ref} className="vocab-modal vocab-bulk-delete-dialog folder-management-dialog" aria-labelledby="folder-management-title" onCancel={event => { event.preventDefault(); onClose() }}>
      <header className="vocab-modal-header">
        <div><h2 id="folder-management-title">Delete selected folder{ids.length === 1 ? '' : 's'}</h2><p>Review the folders and assignments affected.</p></div>
        <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20}/></button>
      </header>
      <div className="bulk-delete-body">
          <div className="bulk-delete-warning"><AlertTriangle size={22} aria-hidden="true"/><div><strong>This action cannot be undone.</strong><p>Selected folders, their subfolders, and associated folder assignments will be permanently deleted. Vocabulary, flashcards, review history, and unselected folders outside these subtrees will remain.</p></div></div>
          <div className="bulk-delete-stats"><div><strong>{affected.size}</strong><span>Folders to delete</span></div><div><strong>{membershipCount}</strong><span>Folder assignments to remove</span></div></div>
        <section><h3>Selected folders</h3><ul className="folder-management-list">{ids.map(id => <li key={id}>{getFolderPath(nodes, id) || id}</li>)}</ul></section>
        {(!valid || error) && <div className="vocab-error" role="alert">{error || 'The folder selection is no longer valid.'}</div>}
      </div>
      <footer className="vocab-modal-footer"><span>{ids.length} selected folder(s)</span><div className="vocab-form-actions">
        <button ref={cancelRef} type="button" className="secondary-button" onClick={onClose}>Cancel</button>
        <button type="button" className="bulk-delete-confirm" disabled={!canSubmit} onClick={submit}><Trash2 size={16}/> Delete {affected.size} folder(s)</button>
      </div></footer>
    </dialog>
  )
}
