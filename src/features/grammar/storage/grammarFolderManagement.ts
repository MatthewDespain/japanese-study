import { createModuleFolderManagement } from '../../../shared/folders/repository/moduleFolderManagement'
import type { MultiScopeStudyRepository, RepositoryRecords } from '../../../shared/storage/repository/contracts'

export function createGrammarFolderManagement(repo:MultiScopeStudyRepository<RepositoryRecords>, collectionId='local-user') {
  return createModuleFolderManagement(repo,'grammar',collectionId)
}
export type GrammarFolderManagement=ReturnType<typeof createGrammarFolderManagement>
export type FolderDeletionPreview=Awaited<ReturnType<GrammarFolderManagement['previewDelete']>>
