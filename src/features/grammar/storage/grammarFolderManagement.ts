import { LOCAL_COLLECTION_ID } from '../../../shared/profile/domain/localProfile'
import { createModuleFolderManagement } from '../../../shared/folders/repository/moduleFolderManagement'
import type { MultiScopeStudyRepository, RepositoryRecords } from '../../../shared/storage/repository/contracts'

export function createGrammarFolderManagement(repo:MultiScopeStudyRepository<RepositoryRecords>, collectionId=LOCAL_COLLECTION_ID) {
  return createModuleFolderManagement(repo,'grammar',collectionId)
}
export type GrammarFolderManagement=ReturnType<typeof createGrammarFolderManagement>
export type FolderDeletionPreview=Awaited<ReturnType<GrammarFolderManagement['previewDelete']>>
