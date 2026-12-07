export interface VocabularyFolder {
  id: string
  name: string
  parentId: string | null
  createdAt: number
  updatedAt: number
}

export interface FolderMembership {
  folderId: string
  wordId: string
}

export interface FolderData {
  version: number
  folders: VocabularyFolder[]
  memberships: FolderMembership[]
}