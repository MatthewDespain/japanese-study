import { useEffect, useId, useRef, useState } from 'react'
import { AlertTriangle, Trash2, X } from 'lucide-react'
import type { FolderNode } from '../types'
import { getDescendantIds, getFolderPath } from '../tree'

interface Props {
  selectedIds: readonly string[]
  nodes: FolderNode[]
  memberships: readonly { folderId: string }[]
  description?: string
  onDelete: (ids: readonly string[]) => boolean | Promise<boolean>
  onClose: () => void
}

export default function FolderManagementDialog({
  selectedIds, nodes, memberships,
  description = 'Deleting these folders removes their subfolders and folder assignments. Study entries are kept.',
  onDelete, onClose
}: Props) {
  const titleId = useId()
  const ref = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const submitting = useRef(false)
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
  async function submit() {
    if (!canSubmit || submitting.current) return
    submitting.current = true
    setError('')
    try {
      const saved = await onDelete(ids)
      if (saved) onClose()
      else setError('Unable to save folder changes. Check the folder storage error.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save folder changes.')
    } finally { submitting.current = false }
  }
  return (
    <dialog ref={ref} className="study-dialog bulk-delete-dialog folder-management-dialog" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); if (!submitting.current) onClose() }}>
      <header className="study-dialog-header">
        <div><h2 id={titleId}>Delete selected folder{ids.length === 1 ? '' : 's'}</h2><p>Review the folders and assignments affected.</p></div>
        <button type="button" className="icon-button" aria-label="Close dialog" onClick={() => { if (!submitting.current) onClose() }}><X size={20}/></button>
      </header>
      <div className="bulk-delete-body">
          <div className="bulk-delete-warning"><AlertTriangle size={22} aria-hidden="true"/><div><strong>This action cannot be undone.</strong><p>{description}</p></div></div>
          <div className="bulk-delete-stats"><div><strong>{affected.size}</strong><span>Folders to delete</span></div><div><strong>{membershipCount}</strong><span>Folder assignments to remove</span></div></div>
        <section><h3>Selected folders</h3><ul className="folder-management-list">{ids.map(id => <li key={id}>{getFolderPath(nodes, id) || id}</li>)}</ul></section>
        {(!valid || error) && <div className="error-notice" role="alert">{error || 'The folder selection is no longer valid.'}</div>}
      </div>
      <footer className="study-dialog-footer"><span>{ids.length} selected folder(s)</span><div className="study-dialog-actions">
        <button ref={cancelRef} type="button" className="secondary-button" onClick={() => { if (!submitting.current) onClose() }}>Cancel</button>
        <button type="button" className="bulk-delete-confirm" disabled={!canSubmit} onClick={submit}><Trash2 size={16}/> Delete {affected.size} folder(s)</button>
      </div></footer>
    </dialog>
  )
}
