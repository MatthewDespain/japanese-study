import type { VocabularyWord, VocabularyCard } from './vocab'
import type { CustomMembershipUpdate } from '../folders/types/bulkFolderAssignment'

export interface BulkDeletionSummary {
  words: number
  flashcards: number
  memberships: number
  reviewRecords: number
}

export interface BulkDeletionPlan {
  words: VocabularyWord[]
  cards: VocabularyCard[]
  memberships: CustomMembershipUpdate[]
  summary: BulkDeletionSummary
}

export interface BulkDeletionOperations {
  updateCustomMemberships: (updates: CustomMembershipUpdate[]) => boolean
  deleteWords: (plan: BulkDeletionPlan) => boolean
}

export type BulkDeletionResult =
  | { success: true; summary: BulkDeletionSummary }
  | { success: false; error: string; rollbackFailed?: boolean }
