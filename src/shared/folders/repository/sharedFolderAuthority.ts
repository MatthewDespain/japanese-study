import { LOCAL_COLLECTION_ID } from '../../profile/domain/localProfile'
import type { AsyncStudyRepository, RepositoryRecords, RepositoryScope, StudySettingsRecord } from '../../storage/repository/contracts'

/** The existing cutover marker uses reviewDaysPresent:false for compatibility
 * with the Vocabulary settings record. Its location is the folders scope,
 * never a study-module settings scope. */
export type SharedFolderMarker = StudySettingsRecord & {
  reviewDaysPresent: false
  sharedFolderVersion: 1
  sourceDigest: string
}
export function sharedFolderScope(collectionId = LOCAL_COLLECTION_ID): RepositoryScope {
  return {collectionId,feature:'folders'}
}

/** Read-only authority check reusable by every study module. The browser
 * entry point additionally requires the explicit v2 database fence. */
export async function readSharedFolderAuthority<R extends RepositoryRecords>(repo: AsyncStudyRepository<R>, collectionId = LOCAL_COLLECTION_ID) {
  const scope=sharedFolderScope(collectionId)
  const page=await repo.read(scope,'settings',{kind:'keys',ids:['study']})
  if(page.revision===null) {
    if(page.records.length) throw new Error('Uninitialized shared folder scope contains settings.')
    const folders=await repo.read(scope,'folders',{kind:'page',filter:{kind:'all'},limit:1},null)
    if(folders.records.length||folders.nextCursor!==null)throw new Error('Uninitialized shared folder scope contains folders.')
    return null
  }
  const marker=page.records[0] as SharedFolderMarker|undefined
  if(!marker || marker.sharedFolderVersion!==1 || marker.reviewDaysPresent!==false ||
    typeof marker.sourceDigest!=='string' || !/^[a-f0-9]{64}$/.test(marker.sourceDigest)) throw new Error('Invalid shared folder authority. Recovery required.')
  return {marker,revision:page.revision}
}
