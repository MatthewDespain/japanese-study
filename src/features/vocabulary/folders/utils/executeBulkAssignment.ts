import type { VocabularyWord } from '../../types/vocab'
import type { FolderNode } from '../../../../shared/folders/types'
import type { FolderMembership } from '../types/folder'
import type {
  BulkAssignmentRequest, BulkAssignmentPlan, BulkAssignmentOperations,
  BulkAssignmentResult, AcademicAssignmentUpdate, CustomMembershipUpdate
} from '../types/bulkFolderAssignment'
import { planBulkAssignment } from './bulkFolderAssignment'
import { sameFolderIds } from '../storage/bulkAssignmentStorage'

interface ExecuteOptions {
  selectedIds: readonly string[]
  request: BulkAssignmentRequest
  reviewedPlan: BulkAssignmentPlan
  // Call these immediately before committing, using hook getters.
  getCurrentWords: () => readonly VocabularyWord[]
  getCurrentFolderSnapshot: () => {
    nodes: readonly FolderNode[]
    memberships: readonly FolderMembership[]
  }
  operations: BulkAssignmentOperations
}

function planSignature(plan: BulkAssignmentPlan): string {
  return JSON.stringify({
    summary: plan.summary,
    changes: [...plan.changes].sort((a, b) => a.wordId.localeCompare(b.wordId)).map(change => ({
      ...change,
      before: { ...change.before, customFolderIds: [...change.before.customFolderIds].sort() },
      after: { ...change.after, customFolderIds: [...change.after.customFolderIds].sort() }
    }))
  })
}

export function executeBulkAssignment(options: ExecuteOptions): BulkAssignmentResult {
  const { selectedIds, request, reviewedPlan, operations } = options
  let plan: BulkAssignmentPlan
  let academic: AcademicAssignmentUpdate[]
  let custom: CustomMembershipUpdate[]
  try {
    const words = options.getCurrentWords()
    const { nodes, memberships } = options.getCurrentFolderSnapshot()
    plan = planBulkAssignment({ selectedIds, request, words, nodes, memberships })
    if (planSignature(plan) !== planSignature(reviewedPlan)) {
      return { success: false, error: 'Assignments changed since preview. Review the updated plan before applying.' }
    }
    if (!plan.changes.length) return { success: true, summary: plan.summary }
    const byId = new Map(words.map(word => [word.id, word]))
    academic = plan.changes.map(change => {
      const word = byId.get(change.wordId)
      if (!word) throw new Error('A selected word is no longer available.')
      return {
        wordId: change.wordId, beforeCourse: word.course, beforeLesson: word.lesson,
        course: change.course, lesson: change.lesson
      }
    })
    custom = plan.changes.filter(change => !sameFolderIds(change.before.customFolderIds, change.after.customFolderIds)).map(change => ({
      wordId: change.wordId,
      beforeFolderIds: change.before.customFolderIds,
      folderIds: change.after.customFolderIds
    }))
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Unable to prepare bulk assignment.' }
  }

  // The provided hooks return false only if their write did not commit.
  // Unexpected throws have an unknown outcome and must block automatic retries.
  if (custom.length) {
    try {
      if (!operations.updateCustomMemberships(custom)) {
        return { success: false, error: 'Unable to save folder memberships. No vocabulary changes were saved.' }
      }
    } catch {
      return { success: false, rollbackFailed: true, error: 'Folder save outcome is uncertain. Reload and inspect assignments before retrying.' }
    }
  }

  let saved: boolean
  try {
    saved = operations.updateAcademicAssignments(academic)
  } catch {
    return { success: false, rollbackFailed: true, error: 'Vocabulary save outcome is uncertain. Reload and inspect assignments before retrying.' }
  }
  if (saved) return { success: true, summary: plan.summary }

  if (custom.length) {
    try {
      const rollback = custom.map(update => ({
        wordId: update.wordId,
        beforeFolderIds: update.folderIds,
        folderIds: update.beforeFolderIds
      }))
      if (!operations.updateCustomMemberships(rollback)) throw new Error('Rollback failed.')
    } catch {
      return { success: false, rollbackFailed: true, error: 'Vocabulary save failed and previous folder assignments could not be restored. Reload and inspect assignments before retrying.' }
    }
  }
  return { success: false, error: 'Unable to save vocabulary. Previous folder assignments were preserved.' }
}
