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

export interface CustomFolder {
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


export interface EntryFolderMembership {
  folderId: string
  entryId: string
}

export interface FolderData<Membership extends { folderId: string } = EntryFolderMembership> {
  version: number
  folders: CustomFolder[]
  memberships: Membership[]
}

export type FolderSelectionState = 'unchecked' | 'indeterminate' | 'checked'
