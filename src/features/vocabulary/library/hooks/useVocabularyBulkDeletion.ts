import { useVocabularyRepository } from '../../storage/live/useVocabularyRepository'
import { useState } from 'react'
import type { LibraryRowSelection } from '../../../../shared/library/useRowSelection'
import type { useFolders } from '../../folders/hooks/useFolders'
import type { BulkDeletionOperations, BulkDeletionPlan, BulkDeletionResult } from '../../types/bulkVocabularyDeletion'
import type { VocabularyCard, VocabularyWord } from '../../types/vocab'
import { executeBulkDeletion } from '../utils/executeBulkDeletion'

type DeletionFolders = Pick<ReturnType<typeof useFolders>, 'getCurrentFolderSnapshot' | 'updateCustomMemberships'>

interface BulkDeletionOptions {
  selection: LibraryRowSelection
  pageWords: readonly VocabularyWord[]
  folders: DeletionFolders
  canManage: boolean
  blocked: boolean
  onBlocked: () => void
  getCurrentWords: () => readonly VocabularyWord[]
  getCurrentVocabularySnapshot: () => { words: readonly VocabularyWord[]; cards: readonly VocabularyCard[] }
  deleteWords: BulkDeletionOperations['deleteWords']
}

interface DeletionReview {
  ids: string[]
  hiddenCount: number
}

export function useVocabularyBulkDeletion({
  selection, pageWords, folders, canManage, blocked, onBlocked, getCurrentWords, getCurrentVocabularySnapshot, deleteWords
}: BulkDeletionOptions) {
  const { session } = useVocabularyRepository()
  const [review, setReview] = useState<DeletionReview | null>(null)
  const canReviewSelection = canManage && selection.selectedCount > 0

  function openSelection() {
    if (!canReviewSelection) return
    setReview({ ids: [...selection.selectedIds], hiddenCount: selection.hiddenSelectedCount })
  }

  function openContextSelection(ids: string[]) {
    if (!canManage) return
    const currentIds = new Set(getCurrentWords().map(word => word.id))
    if (!ids.length || ids.some(id => !currentIds.has(id))) return
    const visible = new Set(pageWords.map(word => word.id))
    setReview({ ids: [...ids], hiddenCount: ids.filter(id => !visible.has(id)).length })
  }

  async function confirm(reviewedPlan: BulkDeletionPlan): Promise<BulkDeletionResult> {
    if (blocked || !review) {
      return {
        success: false,
        error: 'Bulk deletion is unavailable. Reload and inspect saved data before retrying.'
      }
    }
    const result = await session.run(() => executeBulkDeletion({
      selectedIds: review.ids,
      reviewedPlan,
      getCurrentVocabularySnapshot,
      getCurrentFolderSnapshot: folders.getCurrentFolderSnapshot,
      operations: { deleteWords, updateCustomMemberships: folders.updateCustomMemberships }
    }), result => result.success)
    if (result.success) selection.clearSelection()
    else if (result.rollbackFailed) onBlocked()
    return result
  }

  return { review, canReviewSelection, openSelection, openContextSelection, confirm, close: () => setReview(null) }
}
