import { openIndexedDbRepository } from '../../shared/storage/repository/indexeddb/indexedDbRepository'
import { SHARED_FOLDER_DATABASE_VERSION } from '../../shared/storage/repository/indexeddb/schema'
import { captureActiveCollectionAuthority, COLLECTION_AUTHORITY_LOCK } from './collectionAuthority'
import { exportCollection, prepareCollectionRestore, restoreCollection, rehearseCollectionInEmptyRepository, verifyCollectionBackup } from './collectionBackup'
import type { CollectionRestorePreview } from './collectionBackup'
import type { MultiScopeStudyRepository, RepositoryRecords } from '../../shared/storage/repository/contracts'

async function withLive<T>(work:(repo:MultiScopeStudyRepository<RepositoryRecords>,check:()=>Promise<void>)=>Promise<T>){
  if(!navigator.locks)throw new Error('Collection recovery requires Web Locks on a secure browser origin.')
  return navigator.locks.request(COLLECTION_AUTHORITY_LOCK,async()=>{
    const assert=await captureActiveCollectionAuthority(localStorage)
    const check=async()=>assert()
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
  const backup=await verifyCollectionBackup(input)
  const name='japanese-study-collection-rehearsal-'+crypto.randomUUID()
  let repo:Awaited<ReturnType<typeof openIndexedDbRepository<RepositoryRecords>>>|undefined
  try{
    // Rehearse on the same schema fence as live collection storage.
    repo=await openIndexedDbRepository<RepositoryRecords>({name})
    repo.close()
    repo=await openIndexedDbRepository<RepositoryRecords>({name,existingOnly:true,fenceSharedFolders:true})
    return await rehearseCollectionInEmptyRepository(repo,backup)
  }finally{
    repo?.close()
    await new Promise<void>((resolve,reject)=>{
      const removal=indexedDB.deleteDatabase(name)
      removal.onsuccess=()=>resolve()
      removal.onerror=()=>reject(new Error('Disposable rehearsal database could not be removed.'))
      removal.onblocked=()=>reject(new Error('Disposable rehearsal database removal blocked.'))
    })
  }
}
