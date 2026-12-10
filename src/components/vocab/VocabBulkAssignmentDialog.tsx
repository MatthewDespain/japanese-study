import { useEffect, useMemo, useRef, useState } from 'react'
import { X, FolderPlus, FolderMinus, FolderSync, ShieldCheck } from 'lucide-react'
import type { VocabularyWord } from '../../types/vocab'
import type { FolderNode, FolderMembership } from '../../types/folder'
import type { VocabularyFolderAssignment } from '../../types/folderAssignment'
import type {
  AcademicConflictPolicy,
  BulkAssignmentMode,
  BulkAssignmentPlan,
  BulkAssignmentRequest,
  BulkAssignmentResult
} from '../../types/bulkFolderAssignment'
import { planBulkAssignment } from '../../utils/bulkFolderAssignment'
import VocabularyFolderPicker from './folders/VocabularyFolderPicker'
import '../../styles/vocabBulkAssignment.css'

interface VocabBulkAssignmentDialogProps {
  initialMode?: BulkAssignmentMode
  selectedIds: readonly string[]
  hiddenSelectedCount: number
  words: VocabularyWord[]
  nodes: FolderNode[]
  memberships: FolderMembership[]
  onApply: (request: BulkAssignmentRequest, reviewedPlan: BulkAssignmentPlan) => BulkAssignmentResult
  // Parent must block further assignment attempts until storage is checked/reloaded.
  onBlocked: () => void
  onClose: () => void
}

const MODES = [
  { value: 'add', title: 'Add assignments', description: 'Preserve existing assignments and add the selected destinations.', Icon: FolderPlus },
  { value: 'replace', title: 'Replace assignments', description: 'Replace all existing assignments with the selected destinations.', Icon: FolderSync },
  { value: 'remove', title: 'Remove assignments', description: 'Remove only the selected direct assignments.', Icon: FolderMinus }
] as const

export default function VocabBulkAssignmentDialog({
  selectedIds, hiddenSelectedCount, words, nodes, memberships,
  onApply, onBlocked, onClose, initialMode = 'add'
}: VocabBulkAssignmentDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const submittingRef = useRef(false)
  const [mode, setMode] = useState<BulkAssignmentMode>(initialMode)
  const [conflictPolicy, setConflictPolicy] = useState<AcademicConflictPolicy>('keep')
  const [destinations, setDestinations] = useState<VocabularyFolderAssignment>({
    academicFolderId: null, customFolderIds: []
  })
  const [error, setError] = useState('')
  const [blocked, setBlocked] = useState(false)
  const request = useMemo<BulkAssignmentRequest>(() => ({
    mode, destinations, conflictPolicy
  }), [mode, destinations, conflictPolicy])

  const preview = useMemo((): { plan: BulkAssignmentPlan | null; error: string } => {
    try {
      return { plan: planBulkAssignment({ selectedIds, words, nodes, memberships, request }), error: '' }
    } catch (cause) {
      return { plan: null, error: cause instanceof Error ? cause.message : 'Unable to calculate assignment changes.' }
    }
  }, [selectedIds, words, nodes, memberships, request])

  const count = new Set(selectedIds).size
  const hidden = Math.min(count, Math.max(0, hiddenSelectedCount))
  const summary = preview.plan?.summary
  const hasDestinations = destinations.academicFolderId !== null || destinations.customFolderIds.length > 0
  const canApply = !blocked && Boolean(summary && summary.changed > 0 && (mode === 'replace' || hasDestinations))

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => { if (dialog?.open) dialog.close() }
  }, [])

  function handleClose() {
    if (!submittingRef.current) onClose()
  }

  function handleApply() {
    if (!canApply || !preview.plan || submittingRef.current) return
    submittingRef.current = true
    setError('')
    let result: BulkAssignmentResult
    try {
      result = onApply(request, preview.plan)
    } catch {
      result = { success: false, rollbackFailed: true, error: 'The save outcome is uncertain. Reload and inspect your assignments before retrying.' }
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
    <dialog ref={dialogRef} className="vocab-modal vocab-bulk-assignment-dialog"
      aria-labelledby="bulk-assignment-title"
      onCancel={event => { event.preventDefault(); handleClose() }}>
      <header className="vocab-modal-header">
        <div>
          <h2 id="bulk-assignment-title">Organize vocabulary</h2>
          <p>Manage folder assignments for your selected vocabulary.</p>
        </div>
        <button type="button" className="icon-button" aria-label="Close organization dialog" onClick={handleClose}>
          <X size={20} />
        </button>
      </header>

      <div className="bulk-assignment-body">
        <div className="bulk-assignment-selection">
          <strong>{count.toLocaleString()} {count === 1 ? 'word' : 'words'} selected</strong>
          {hidden > 0 && <span>{(count - hidden).toLocaleString()} visible · {hidden.toLocaleString()} outside current view. All selected words are included.</span>}
        </div>

        <fieldset className="bulk-assignment-fieldset" disabled={blocked}>
          <legend>Assignment mode</legend>
          <div className="bulk-assignment-modes">
            {MODES.map(({ value, title, description, Icon }) => (
              <label key={value} className={`bulk-assignment-mode${mode === value ? ' active' : ''}`}>
                <input type="radio" name="bulk-assignment-mode" value={value} checked={mode === value}
                  onChange={() => { setMode(value); setConflictPolicy('keep'); setError('') }} />
                <Icon size={19} aria-hidden="true" />
                <span><strong>{title}</strong><small>{description}</small></span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="bulk-assignment-fieldset" disabled={blocked}>
          <legend>{mode === 'remove' ? 'Assignments to remove' : 'Destination folders'}</legend>
          <VocabularyFolderPicker nodes={nodes} value={destinations}
            onChange={value => { if (!blocked) { setDestinations(value); setError('') } }} />
          {mode === 'remove' && <p className="bulk-assignment-help">Only direct memberships are removed. Descendant folders are not affected.</p>}
          {mode === 'replace' && <p className="bulk-assignment-warning">{hasDestinations ? 'All existing assignments not selected above will be removed.' : 'All explicit assignments will be removed. Words will appear under Custom Content.'}</p>}
          {mode !== 'replace' && !hasDestinations && <p className="bulk-assignment-help">Select at least one folder to {mode === 'add' ? 'add' : 'remove'}.</p>}
        </fieldset>

        {mode === 'add' && destinations.academicFolderId !== null && Boolean(summary?.academicConflicts) && (
          <fieldset className="bulk-assignment-fieldset bulk-assignment-conflicts" disabled={blocked}>
            <legend>Academic lesson conflicts</legend>
            <p>{summary?.academicConflicts.toLocaleString()} selected {summary?.academicConflicts === 1 ? 'word already belongs' : 'words already belong'} to a different lesson.</p>
            <label><input type="radio" name="bulk-academic-conflict" checked={conflictPolicy === 'keep'} onChange={() => { setConflictPolicy('keep'); setError('') }} /> Keep existing lesson</label>
            <label><input type="radio" name="bulk-academic-conflict" checked={conflictPolicy === 'replace'} onChange={() => { setConflictPolicy('replace'); setError('') }} /> Replace existing lesson</label>
            <small>Custom folder additions will still be applied to these words.</small>
          </fieldset>
        )}

        {summary && (
          <section className="bulk-assignment-preview" aria-label="Assignment change preview" aria-live="polite">
            <h3>Change preview</h3>
            <div className="bulk-assignment-stats">
              {[
                ['Selected', summary.selected], ['Will change', summary.changed], ['Unchanged', summary.unchanged]
              ].map(([label, value]) => <div key={label}><strong>{value.toLocaleString()}</strong><span>{label}</span></div>)}
            </div>
            <dl className="bulk-assignment-details">
              <div><dt>Custom memberships added</dt><dd>{summary.customAdded.toLocaleString()}</dd></div>
              <div><dt>Custom memberships removed</dt><dd>{summary.customRemoved.toLocaleString()}</dd></div>
              <div><dt>Academic assignments changed</dt><dd>{summary.academicChanged.toLocaleString()}</dd></div>
              <div><dt>Academic conflicts preserved</dt><dd>{summary.academicConflictsPreserved.toLocaleString()}</dd></div>
            </dl>
            {summary.changed === 0 && <p className="bulk-assignment-help">No assignments would change.</p>}
          </section>
        )}
        {preview.error && <div className="vocab-error" role="alert">{preview.error}</div>}
        {error && <div className="vocab-error" role="alert">{error}</div>}
        {blocked && <p className="bulk-assignment-warning" role="alert">Further attempts are blocked. Close this dialog, reload the website, and inspect the saved assignments before retrying.</p>}
        <p className="bulk-assignment-protection"><ShieldCheck size={18} aria-hidden="true" /> Vocabulary, flashcards, and review progress will be preserved. Unassigned words appear under Custom Content.</p>
      </div>

      <footer className="vocab-modal-footer">
        <p className="vocab-footer-note">{(summary?.changed ?? 0).toLocaleString()} {summary?.changed === 1 ? 'word' : 'words'} will change</p>
        <div className="vocab-form-actions">
          <button type="button" className="secondary-button" onClick={handleClose}>{blocked ? 'Close' : 'Cancel'}</button>
          <button type="button" className="primary-button" disabled={!canApply} onClick={handleApply}>Apply assignments</button>
        </div>
      </footer>
    </dialog>
  )
}
