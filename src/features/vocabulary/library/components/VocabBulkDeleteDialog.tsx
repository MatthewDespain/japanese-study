import { useMemo, useRef, useState } from 'react'
import BulkDeleteDialog from '../../../../shared/library/components/BulkDeleteDialog'
import type { VocabularyWord, VocabularyCard } from '../../types/vocab'
import type { FolderNode } from '../../../../shared/folders/types'
import type { FolderMembership } from '../../folders/types/folder'
import type { BulkDeletionPlan, BulkDeletionResult } from '../../types/bulkVocabularyDeletion'
import { planBulkDeletion, sameDeletionPlan } from '../utils/bulkVocabularyDeletion'
import FuriganaText from '../../../../shared/japanese/FuriganaText'

interface VocabBulkDeleteDialogProps {
  selectedIds: readonly string[]
  hiddenSelectedCount: number
  words: VocabularyWord[]
  cards: VocabularyCard[]
  nodes: FolderNode[]
  memberships: FolderMembership[]
  onDelete: (reviewedPlan: BulkDeletionPlan) => BulkDeletionResult | Promise<BulkDeletionResult>
  onBlocked: () => void
  onClose: () => void
}

export default function VocabBulkDeleteDialog({
  selectedIds, hiddenSelectedCount, words, cards, nodes, memberships,
  onDelete, onBlocked, onClose
}: VocabBulkDeleteDialogProps) {
  const submittingRef = useRef(false)
  const [error, setError] = useState('')
  const [blocked, setBlocked] = useState(false)
  const [busy,setBusy]=useState(false)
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
  function handleClose() {
    if (!submittingRef.current) onClose()
  }

  async function handleDelete() {
    if (!canDelete || !reviewedPlan || submittingRef.current) return
    submittingRef.current = true
    setBusy(true)
    setError('')
    let result: BulkDeletionResult
    try {
      result = await onDelete(reviewedPlan)
    } catch {
      result = { success: false, rollbackFailed: true, error: 'The deletion outcome is uncertain. Reload and inspect storage before retrying.' }
    }
    if (result.success) {
      onClose()
      return
    }
    submittingRef.current = false
    setBusy(false)
    setError(result.error)
    if (result.rollbackFailed) {
      setBlocked(true)
      onBlocked()
    }
  }

  return <BulkDeleteDialog contentName="vocabulary" countLabel="Vocabulary words" singular="word" plural="words"
    summary={summary&&{...summary,entries:summary.words}}
    items={preview.plan?listedWords.map(word=>({id:word.id,primary:<FuriganaText japanese={word.japanese} furigana={word.furigana}/>,secondary:word.meaning})):null}
    hidden={hidden} previewError={preview.error} error={error} stale={stale} blocked={blocked} busy={busy} canDelete={canDelete}
    onAcceptPreview={()=>{setReviewedPlan(preview.plan);setError('')}} onConfirm={handleDelete} onClose={handleClose}/>
}
