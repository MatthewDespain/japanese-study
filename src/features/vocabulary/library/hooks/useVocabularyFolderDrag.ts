import { useVocabularyRepository } from '../../storage/live/useVocabularyRepository'
import { useRef, useState } from 'react'
import type { DragEvent } from 'react'
import type { FolderEntryDrop } from '../../../../shared/folders/folderDrop'
import type { FolderNotice } from '../../../../shared/folders/useFolderNotice'
import type { LibraryRowSelection } from '../../../../shared/library/useRowSelection'
import type { useFolders } from '../../folders/hooks/useFolders'
import type { BulkAssignmentOperations, BulkAssignmentPlan, BulkAssignmentRequest } from '../../folders/types/bulkFolderAssignment'
import { planBulkAssignment } from '../../folders/utils/bulkFolderAssignment'
import { executeBulkAssignment } from '../../folders/utils/executeBulkAssignment'
import { vocabularyDropRequest, VOCABULARY_DRAG_TYPE } from '../../folders/utils/vocabularyDrop'
import type { VocabularyWord } from '../../types/vocab'

type DragFolders = Pick<ReturnType<typeof useFolders>, 'getCurrentFolderSnapshot' | 'updateCustomMemberships'>

interface VocabularyDragOptions {
  enabled: boolean
  selection: LibraryRowSelection
  folders: DragFolders
  getCurrentWords: () => readonly VocabularyWord[]
  updateAcademicAssignments: BulkAssignmentOperations['updateAcademicAssignments']
  onDragStart: () => void
  onNotice: (notice: FolderNotice | null) => void
  onBlocked: () => void
}

export function useVocabularyFolderDrag({
  enabled, selection, folders, getCurrentWords, updateAcademicAssignments, onDragStart, onNotice, onBlocked
}: VocabularyDragOptions) {
  const { session } = useVocabularyRepository()
  const dragIds = useRef<readonly string[]>([])
  const [count, setCount] = useState(0)
  const [targetId, setTargetId] = useState<string | null>(null)

  const [confirmation, setConfirmation] = useState<{ ids: readonly string[]; request: BulkAssignmentRequest; reviewedPlan: BulkAssignmentPlan } | null>(null)

  function finish() {
    dragIds.current = []
    setCount(0)
    setTargetId(null)
  }

  function start(event: DragEvent<HTMLTableRowElement>, id: string) {
    if (!enabled || confirmation || (event.target instanceof Element && event.target.closest('button, input, a, summary, select, textarea'))) {
      event.preventDefault()
      return
    }
    onDragStart()
    const ids = selection.isSelected(id) ? [...selection.selectedIds] : [id]
    if (!selection.isSelected(id)) selection.selectRow(id)
    dragIds.current = ids
    setCount(ids.length)
    setTargetId(null)
    onNotice(null)
    event.dataTransfer.effectAllowed = 'copyMove'
    event.dataTransfer.setData(VOCABULARY_DRAG_TYPE, 'vocabulary')
    // The native drag image is captured synchronously.
    const preview = document.createElement('div')
    preview.className = 'drag-preview'
    preview.textContent = `${ids.length} vocabulary ${ids.length === 1 ? 'word' : 'words'}`
    document.body.append(preview)
    event.dataTransfer.setDragImage(preview, 12, 12)
    window.setTimeout(() => preview.remove(), 0)
  }

  function drop(folderId: string) {
    const ids = [...dragIds.current]
    finish()
    if (!ids.length || !enabled) return
    try {
      const { nodes, memberships } = folders.getCurrentFolderSnapshot()
      const node = nodes.find(item => item.id === folderId)
      const request = vocabularyDropRequest(node)
      if (!request || !node) throw new Error('This destination cannot receive vocabulary.')
      const reviewedPlan = planBulkAssignment({ selectedIds: ids, request, words: getCurrentWords(), nodes, memberships })
      if (!reviewedPlan.changes.length) {
        onNotice({ text: 'No folder assignments changed.', error: false })
        selection.clearSelection()
        return
      }
      if (node.type === 'root') {
        setConfirmation({ ids, request, reviewedPlan })
        return
      }
      applyAssignment(ids, request, reviewedPlan)
    } catch (error) {
      onNotice({ text: error instanceof Error ? error.message : 'Unable to organize vocabulary.', error: true })
    }
  }

  async function applyAssignment(ids: readonly string[], request: BulkAssignmentRequest, reviewedPlan: BulkAssignmentPlan) {
    if (!enabled) { onBlocked(); return }
    try {
      const result = await session.run(() => executeBulkAssignment({
        selectedIds: ids, request, reviewedPlan, getCurrentWords,
        getCurrentFolderSnapshot: folders.getCurrentFolderSnapshot,
        operations: { updateAcademicAssignments, updateCustomMemberships: folders.updateCustomMemberships }
      }), result => result.success)
      if (!result.success) {
        if (result.rollbackFailed) onBlocked()
        onNotice({ text: result.error, error: true })
        return
      }
      selection.clearSelection()
      onNotice({ text: `Updated folder assignments for ${result.summary.changed} word(s).`, error: false })
    } catch (error) {
      onNotice({ text: error instanceof Error ? error.message : 'Unable to organize vocabulary.', error: true })
    }
  }

  const entryDrop: FolderEntryDrop = {
    active: count > 0 && enabled,
    mimeType: VOCABULARY_DRAG_TYPE,
    targetId,
    getDropEffect: node => {
      const request = vocabularyDropRequest(node)
      return request && (request.mode === 'replace' ? 'move' : 'copy')
    },
    onTargetChange: setTargetId,
    onDrop: drop
  }

  return {
    count,
    confirmation,
    cancelConfirmation: () => setConfirmation(null),
    confirmAssignment: () => {
      if (!confirmation) return
      setConfirmation(null)
      applyAssignment(confirmation.ids, confirmation.request, confirmation.reviewedPlan)
    },
    entryDrop,
    getRowDragProps: (word: VocabularyWord) => ({
      draggable: enabled && !confirmation,
      onDragStart: (event: DragEvent<HTMLTableRowElement>) => start(event, word.id),
      onDragEnd: finish
    })
  }
}
