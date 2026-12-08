export const USF_FOLDER_ID = 'root:usf'

export const CUSTOM_CONTENT_FOLDER_ID = 'root:custom'

export const ROOT_FOLDER_IDS = [
  USF_FOLDER_ID,
  CUSTOM_CONTENT_FOLDER_ID
] as const


// ========================================
// Folder types
// ========================================

export type FolderType =
  | 'root'
  | 'course'
  | 'lesson'
  | 'custom'


// ========================================
// Persisted custom folders
// ========================================

export interface VocabularyFolder {
  id: string
  name: string
  parentId: string | null
  createdAt: number
  updatedAt: number
}


// ========================================
// Unified folder nodes
// ========================================

export interface FolderNode {
  id: string
  name: string
  type: FolderType
  parentId: string | null

  courseId?: string
  lessonId?: string
}


// ========================================
// Folder membership
// ========================================

export interface FolderMembership {
  folderId: string
  wordId: string
}


// ========================================
// Persistent folder data
// ========================================

export interface FolderData {
  version: number
  folders: VocabularyFolder[]
  memberships: FolderMembership[]
}


// ========================================
// Folder selection
// ========================================

export type FolderSelectionState =
  | 'unchecked'
  | 'indeterminate'
  | 'checked'