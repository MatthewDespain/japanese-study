import { LOCAL_PROFILE, requireLocalProfile } from '../../../shared/profile/domain/localProfile'
import type { ActiveProfile } from '../../../shared/profile/domain/profileTypes'
import { openIndexedDbRepository } from '../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { SHARED_FOLDER_DATABASE_VERSION } from '../../../shared/storage/repository/indexeddb/schema'
import { createGrammarRepository } from './grammarRepository'
import { createGrammarReviewRepository } from './grammarReviewRepository'
import { createGrammarFolderManagement } from './grammarFolderManagement'
import type { GrammarRepositoryRecords } from './grammarRecords'

/** Browser entry point for the later Grammar Library. Never creates a database,
 * activates storage, writes localStorage, or initializes an empty Grammar scope. */
export async function openGrammarRepository(profile:ActiveProfile=LOCAL_PROFILE) {
  const {collectionId}=requireLocalProfile(profile)
  const repo=await openIndexedDbRepository<GrammarRepositoryRecords>({existingOnly:true})
  try {
    if(repo.databaseVersion!==SHARED_FOLDER_DATABASE_VERSION)throw new Error('Activate shared folders before opening Grammar.')
    const service=createGrammarRepository(repo,collectionId)
    const snapshot=await service.read()
    return {service,reviewService:createGrammarReviewRepository(repo,collectionId),folderManagement:createGrammarFolderManagement(repo,collectionId),snapshot,close:()=>repo.close()}
  } catch(error) {repo.close();throw error}
}
