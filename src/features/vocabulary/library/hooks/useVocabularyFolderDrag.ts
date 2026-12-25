import { useVocabularyRepository } from '../../storage/live/useVocabularyRepository'
import { useState } from 'react'
import { useLibraryEntryDrag } from '../../../../shared/library/useLibraryEntryDrag'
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
  const [confirmation, setConfirmation] = useState<{ ids: readonly string[]; request: BulkAssignmentRequest; reviewedPlan: BulkAssignmentPlan } | null>(null)

  function drop(ids: readonly string[], folderId: string) {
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

  const drag = useLibraryEntryDrag({
    enabled: enabled && !confirmation,
    selection,
    mimeType: VOCABULARY_DRAG_TYPE,
    payload: 'vocabulary',
    previewLabel: count => count + ' vocabulary ' + (count === 1 ? 'word' : 'words'),
    interactiveSelector: 'button,input,a,summary,select,textarea',
    beforeStart: onDragStart,
    afterSelection: () => onNotice(null),
    getDropEffect: node => {
      const request = vocabularyDropRequest(node)
      return request && (request.mode === 'replace' ? 'move' : 'copy')
    },
    onDrop: drop
  })

  return {
    ...drag,
    confirmation,
    cancelConfirmation: () => setConfirmation(null),
    confirmAssignment: () => {
      if (!confirmation) return
      setConfirmation(null)
      applyAssignment(confirmation.ids, confirmation.request, confirmation.reviewedPlan)
    }
  }
}
