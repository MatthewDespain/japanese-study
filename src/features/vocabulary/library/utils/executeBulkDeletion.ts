import type { VocabularyWord, VocabularyCard } from '../../types/vocab'
import type { FolderNode } from '../../../../shared/folders/types'
import type { FolderMembership } from '../../folders/types/folder'
import type { BulkDeletionPlan, BulkDeletionOperations, BulkDeletionResult } from '../../types/bulkVocabularyDeletion'
import { planBulkDeletion, sameDeletionPlan } from './bulkVocabularyDeletion'

interface ExecuteOptions {
  selectedIds: readonly string[]
  reviewedPlan: BulkDeletionPlan
  getCurrentVocabularySnapshot: () => { words: readonly VocabularyWord[]; cards: readonly VocabularyCard[] }
  getCurrentFolderSnapshot: () => { nodes: readonly FolderNode[]; memberships: readonly FolderMembership[] }
  operations: BulkDeletionOperations
}

export function executeBulkDeletion(options: ExecuteOptions): BulkDeletionResult {
  const { operations } = options
  let plan: BulkDeletionPlan
  try {
    plan = planBulkDeletion({ selectedIds: options.selectedIds, ...options.getCurrentVocabularySnapshot(), ...options.getCurrentFolderSnapshot() })
    if (!sameDeletionPlan(plan, options.reviewedPlan)) return { success: false, error: 'Vocabulary or assignments changed since preview. Review deletion again.' }
    if (!plan.words.length) return { success: true, summary: plan.summary }
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Unable to prepare deletion.' }
  }
  // A false return from the hooks means the write did not commit.
  if (plan.memberships.length) {
    try {
      if (!operations.updateCustomMemberships(plan.memberships)) return { success: false, error: 'Unable to remove memberships. No vocabulary was deleted.' }
    } catch {
      return { success: false, rollbackFailed: true, error: 'Folder save outcome is uncertain. Reload and inspect storage before retrying.' }
    }
  }
  try {
    if (operations.deleteWords(plan)) return { success: true, summary: plan.summary }
  } catch {
    // Do not restore memberships to words that may already have been deleted.
    return { success: false, rollbackFailed: true, error: 'Vocabulary deletion outcome is uncertain. Reload and inspect storage before retrying.' }
  }
  if (plan.memberships.length) {
    try {
      if (!operations.updateCustomMemberships(plan.memberships.map(update => ({ wordId: update.wordId, beforeFolderIds: [], folderIds: update.beforeFolderIds })))) throw new Error('Rollback failed.')
    } catch {
      return { success: false, rollbackFailed: true, error: 'Deletion failed and memberships could not be restored. Reload and inspect storage before retrying.' }
    }
  }
  return { success: false, error: 'Unable to delete vocabulary. Previous memberships were preserved.' }
}
