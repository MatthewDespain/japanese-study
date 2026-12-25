import type { MultiScopeStudyRepository, MultiScopeRepositoryCommit } from '../../../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../../../shared/storage/repository/indexeddb/requestDigest'
import { openIndexedDbRepository } from '../../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { DATABASE_VERSION, SHARED_FOLDER_DATABASE_VERSION } from '../../../../../shared/storage/repository/indexeddb/schema'
import { readAuthority, verifyRetainedVocabulary } from '../../live/vocabularyAuthority'
import { createSharedVocabularyRepository, readSharedFolderAuthority, validateActiveSharedFolders } from '../../live/sharedVocabularyRepository'
import type { SharedFolderMarker } from '../../live/sharedVocabularyRepository'
import { readVocabularyRecords, VOCABULARY_SCOPE, diffVocabularyRecords } from '../../live/vocabularyRepositorySession'
import { exportVocabularySnapshotBackup } from '../../live/currentVocabularyBackup'
import { reconstructLegacyVocabulary } from '../vocabularyMigration'
import type { VocabularyRepositoryRecords } from '../vocabularyMigration'
import { captureSharedFolderBackup, verifySharedFolderBackup } from './sharedFolderMigration'

type Repo=MultiScopeStudyRepository<VocabularyRepositoryRecords>
export const SHARED_FOLDER_CONFIRMATION='ACTIVATE SHARED FOLDERS'

/** Internal seam: caller must hold authority lock and have fenced older
 * physical database clients before invoking this transaction. */
export async function activateSharedFolderRepository(repo:Repo,input:unknown,confirmation:string) {
  if(confirmation!==SHARED_FOLDER_CONFIRMATION)throw new Error('Explicit shared folder activation confirmation required.')
  const backup=await verifySharedFolderBackup(input)
  const active=await readSharedFolderAuthority(repo)
  if(active) {
    if(active.marker.sourceDigest!==backup.sha256)throw new Error('Shared folders are already active. No migration or overwrite attempted.')
    await validateActiveSharedFolders(repo,active)
    const current=await readVocabularyRecords(createSharedVocabularyRepository(repo))
    // Only exact parity is considered a verified retry. Never overwrite more
    // recent study data if another tab has already resumed after activation.
    if(diffVocabularyRecords(backup.records,current.records).length)throw new Error('Shared folders already active; data changed since backup. Open Vocabulary normally. No changes made.')
    return {activated:true,replayed:true,foldersMoved:backup.records.folders.length,recordParity:true}
  }
  const current=await captureSharedFolderBackup(repo,backup.createdAt)
  if(current.sha256!==backup.sha256)throw new Error('Backup is stale or belongs to a different database. Export a fresh backup.')
  const marker:SharedFolderMarker={id:'study',reviewDaysPresent:false,sharedFolderVersion:1,sourceDigest:backup.sha256}
  const plan:MultiScopeRepositoryCommit<VocabularyRepositoryRecords>={collectionId:VOCABULARY_SCOPE.collectionId,operationId:'shared-folders-activate:'+backup.sha256,participants:[
    {feature:'vocabulary',expectedRevision:backup.sourceRevision,mutations:backup.records.folders.map(f=>({store:'folders',kind:'delete',id:f.id}))},
    {feature:'folders',expectedRevision:null,mutations:[
      ...backup.records.folders.map(record=>({store:'folders' as const,kind:'insert' as const,record})),
      {store:'settings',kind:'insert',record:marker}
    ]},
    {feature:'grammar',expectedRevision:null,mutations:[]},
    {feature:'kanji',expectedRevision:null,mutations:[]}
  ]}
  const receipt=await repo.commitAcrossScopes(plan)
  const authority=await readSharedFolderAuthority(repo)
  if(!authority||authority.marker.sourceDigest!==backup.sha256)throw new Error('Activation receipt not verified. Reload or inspect recovery export.')
  await validateActiveSharedFolders(repo,authority)
  const loaded=await readVocabularyRecords(createSharedVocabularyRepository(repo))
  if(diffVocabularyRecords(backup.records,loaded.records).length)throw new Error('Activation readback differs. Stop and inspect current backup. No automatic rollback.')
  return {activated:true,replayed:receipt.replayed,foldersMoved:backup.records.folders.length,recordParity:true}
}

/** Same-origin activation. Validate the file and source BEFORE the version-only
 * fence; revalidate after it, since a v1 tab might have written while closing. */
export async function activateLiveSharedFolders(input:unknown,confirmation:string) {
  if(confirmation!==SHARED_FOLDER_CONFIRMATION)throw new Error('Explicit shared folder activation confirmation required.')
  const backup=await verifySharedFolderBackup(input)
  if(!navigator.locks)throw new Error('Activation requires Web Locks on a secure browser origin.')
  return navigator.locks.request('japanese-study-vocabulary-authority',async()=>{
    const authority=readAuthority(localStorage)
    if(authority?.state!=='active')throw new Error('Active IndexedDB Vocabulary authority required.')
    const retained=await verifyRetainedVocabulary(localStorage,authority)
    function assertContext(){
      if(canonicalJson(readAuthority(localStorage))!==canonicalJson(authority)||retained.values.some(v=>localStorage.getItem(v.key)!==v.raw))throw new Error('Vocabulary authority or retained legacy data changed.')
    }
    const before=await openIndexedDbRepository<VocabularyRepositoryRecords>({existingOnly:true})
    try {
      const active=await readSharedFolderAuthority(before)
      if(active){
        if(before.databaseVersion!==SHARED_FOLDER_DATABASE_VERSION)throw new Error('Shared authority exists without database version fence.')
        assertContext()
        const result=await activateSharedFolderRepository(before,backup,confirmation)
        assertContext()
        return result
      }
      if(![DATABASE_VERSION,SHARED_FOLDER_DATABASE_VERSION].includes(before.databaseVersion))throw new Error('Unsupported database version.')
      if((await captureSharedFolderBackup(before,backup.createdAt)).sha256!==backup.sha256)throw new Error('Backup is stale or belongs to a different database. Export a fresh backup.')
      assertContext()
    } finally {before.close()}
    const fenced=await openIndexedDbRepository<VocabularyRepositoryRecords>({existingOnly:true,fenceSharedFolders:true})
    try {
      if(fenced.databaseVersion!==SHARED_FOLDER_DATABASE_VERSION)throw new Error('Older clients are not fenced.')
      assertContext()
      const report=await activateSharedFolderRepository(fenced,backup,confirmation)
      assertContext()
      return report
    } finally {fenced.close()}
  })
}

/** Recovery path for the exact pre-activation file. Convert to the accepted
 * portable recovery format without touching any database. Restore only on a
 * clean origin; never overwrite the active shared hierarchy. */
export async function convertSharedFolderBackupForRecovery(input:unknown) {
  const backup=await verifySharedFolderBackup(input)
  return exportVocabularySnapshotBackup(reconstructLegacyVocabulary(backup.records),backup.createdAt)
}
