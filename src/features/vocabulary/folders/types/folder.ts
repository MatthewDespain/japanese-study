import type { CustomFolder, FolderData as SharedFolderData } from '../../../../shared/folders/types'

export const LEGACY_VOCABULARY_ROOT_ID = 'main'

export type VocabularyFolder = CustomFolder

// Vocabulary storage uses wordId in the existing localStorage format.
export interface FolderMembership {
  folderId: string
  wordId: string
}

export type FolderData = SharedFolderData<FolderMembership>
