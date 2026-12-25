import { openIndexedDbRepository } from '../../shared/storage/repository/indexeddb/indexedDbRepository'
import { SHARED_FOLDER_DATABASE_VERSION } from '../../shared/storage/repository/indexeddb/schema'
import { readAuthority, verifyRetainedVocabulary } from '../../features/vocabulary/storage/live/vocabularyAuthority'
import { exportCollection, prepareCollectionRestore, restoreCollection } from './collectionBackup'
import type { CollectionRestorePreview } from './collectionBackup'
import type { MultiScopeStudyRepository, RepositoryRecords } from '../../shared/storage/repository/contracts'

async function withLive<T>(work:(repo:MultiScopeStudyRepository<RepositoryRecords>,check:()=>Promise<void>)=>Promise<T>){
  if(!navigator.locks)throw new Error('Collection recovery requires Web Locks on a secure browser origin.')
  return navigator.locks.request('japanese-study-vocabulary-authority',async()=>{
    const marker=readAuthority(localStorage)
    if(marker?.state!=='active')throw new Error('Activate Vocabulary and shared folders on this origin first.')
    const check=async()=>{
      if(JSON.stringify(readAuthority(localStorage))!==JSON.stringify(marker))throw new Error('Storage authority changed.')
      await verifyRetainedVocabulary(localStorage,marker)
    }
    await check()
    const repo=await openIndexedDbRepository<RepositoryRecords>({existingOnly:true})
    try{
      if(repo.databaseVersion!==SHARED_FOLDER_DATABASE_VERSION)throw new Error('Shared folder database version is required.')
      const result=await work(repo,check)
      await check()
      return result
    }finally{repo.close()}
  })
}
export const exportLiveCollection=()=>withLive(repo=>exportCollection(repo))
export const previewLiveCollectionRestore=(source:unknown)=>withLive(repo=>prepareCollectionRestore(repo,source))
export const executeLiveCollectionRestore=(source:unknown,preview:CollectionRestorePreview,safety:unknown,confirm:string)=>withLive((repo,check)=>restoreCollection(repo,source,preview,safety,confirm,check))

/** Verify the selected private file against native IndexedDB in a disposable DB.
 * Never opens or writes the authoritative database. */
export async function rehearseCollectionBackup(input:unknown){
  const {verifyCollectionBackup,COLLECTION_FEATURES}=await import('./collectionBackup')
  const {REPOSITORY_STORES}=await import('../../shared/storage/repository/contracts')
  const {canonicalJson}=await import('../../shared/storage/repository/indexeddb/requestDigest')
  const backup=await verifyCollectionBackup(input)
  const name='japanese-study-collection-rehearsal-'+crypto.randomUUID()
  const repo=await openIndexedDbRepository<RepositoryRecords>({name})
  try{
    const participants=COLLECTION_FEATURES.map(feature=>({feature,expectedRevision:null,mutations:REPOSITORY_STORES.flatMap(store=>backup.scopes[feature][store].map(record=>({store,kind:'insert',record}) as import('../../shared/storage/repository/contracts').RepositoryMutation<RepositoryRecords>))}))
    await repo.commitAcrossScopes({collectionId:'local-user',operationId:'rehearsal',participants})
    const readback=await exportCollection(repo,backup.createdAt)
    if(canonicalJson(readback.backup)!==canonicalJson(backup))throw new Error('Native rehearsal did not reproduce the backup exactly.')
    return {sha256:backup.sha256}
  }finally{
    repo.close()
    await new Promise<void>((resolve,reject)=>{
      const removal=indexedDB.deleteDatabase(name)
      removal.onsuccess=()=>resolve()
      removal.onerror=()=>reject(new Error('Disposable rehearsal database could not be removed.'))
      removal.onblocked=()=>reject(new Error('Disposable rehearsal database removal blocked.'))
    })
  }
}
