import type {
  VocabularyFolderAssignment
} from './folderAssignment'

export type BulkAssignmentMode =
  | 'add'
  | 'replace'
  | 'remove'

export type AcademicConflictPolicy =
  | 'keep'
  | 'replace'

export interface BulkAssignmentRequest {
  mode: BulkAssignmentMode
  destinations: VocabularyFolderAssignment
  conflictPolicy: AcademicConflictPolicy
}

export interface BulkAssignmentChange {
  wordId: string

  before: VocabularyFolderAssignment
  after: VocabularyFolderAssignment

  course: string
  lesson: string

  academicChanged: boolean
}

export interface BulkAssignmentSummary {
  selected: number
  changed: number
  unchanged: number

  customAdded: number
  customRemoved: number

  academicChanged: number
  academicConflicts: number
  academicConflictsPreserved: number
}

export interface BulkAssignmentPlan {
  changes: BulkAssignmentChange[]
  summary: BulkAssignmentSummary
}
// Compare-and-set updates used by the batch storage operations.
export interface AcademicAssignmentUpdate {
  wordId: string
  beforeCourse: string
  beforeLesson: string
  course: string
  lesson: string
}

export interface CustomMembershipUpdate {
  wordId: string
  beforeFolderIds: string[]
  folderIds: string[]
}

export interface BulkAssignmentOperations {
  updateAcademicAssignments: (updates: AcademicAssignmentUpdate[]) => boolean
  updateCustomMemberships: (updates: CustomMembershipUpdate[]) => boolean
}

export type BulkAssignmentResult =
  | { success: true; summary: BulkAssignmentSummary }
  | { success: false; error: string; rollbackFailed?: boolean }
