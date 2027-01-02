import { openIndexedDbRepository } from '../../shared/storage/repository/indexeddb/indexedDbRepository'
import { SHARED_FOLDER_DATABASE_VERSION } from '../../shared/storage/repository/indexeddb/schema'
import { captureActiveCollectionAuthority, COLLECTION_AUTHORITY_LOCK } from './collectionAuthority'
import { exportFullCollection, prepareFullCollectionRestore, restoreFullCollection, rehearseFullCollection, verifyPortableCollectionBackup } from './fullCollectionBackup'
import type { FullCollectionRestorePreview } from './fullCollectionBackup'
import type { MultiScopeStudyRepository, RepositoryRecords } from '../../shared/storage/repository/contracts'
import { LOCAL_PROFILE, LOCAL_USER_ID } from '../../shared/profile/domain/localProfile'
import { openLocalSettingsRepository, openIndexedDbSettingsRepository } from '../../shared/settings/repository/indexedDbSettingsRepository'
import type { SettingsRecoveryRepository } from '../../shared/settings/repository/settingsRecoveryRepository'
import { withExclusiveRecoveryLease } from '../../shared/settings/integration/settingsRecoveryLease'

async function withLive<T>(work:(repo:MultiScopeStudyRepository<RepositoryRecords>,recovery:SettingsRecoveryRepository,check:()=>Promise<void>)=>Promise<T>){
  return withExclusiveRecoveryLease(()=>navigator.locks.request(COLLECTION_AUTHORITY_LOCK,async()=>{
    const assert=await captureActiveCollectionAuthority(localStorage)
    const check=async()=>assert()
    const repo=await openIndexedDbRepository<RepositoryRecords>({existingOnly:true})
    let settings:Awaited<ReturnType<typeof openLocalSettingsRepository>>|undefined
    try{
      if(repo.databaseVersion!==SHARED_FOLDER_DATABASE_VERSION)throw new Error('Shared folder database version is required.')
      settings=await openLocalSettingsRepository(LOCAL_PROFILE)
      const result=await work(repo,settings.recovery,check)
      await check()
      return result
    }finally{settings?.close();repo.close()}
  }))
}
export const exportLiveCollection=(includeLocal=true)=>withLive((repo,recovery)=>exportFullCollection(repo,recovery,includeLocal))
export const previewLiveCollectionRestore=(source:unknown)=>withLive((repo,recovery)=>prepareFullCollectionRestore(repo,recovery,source))
export const executeLiveCollectionRestore=(source:unknown,preview:FullCollectionRestorePreview,safety:unknown,confirm:string)=>withLive((repo,recovery,check)=>restoreFullCollection(repo,recovery,source,preview,safety,confirm,check))

function deleteRehearsal(name:string){
  return new Promise<void>((resolve,reject)=>{
    const removal=indexedDB.deleteDatabase(name)
    removal.onsuccess=()=>resolve()
    removal.onerror=()=>reject(new Error('Disposable rehearsal database could not be removed.'))
    removal.onblocked=()=>reject(new Error('Disposable rehearsal database removal blocked.'))
  })
}
/** Native rehearsal uses only randomly named disposable databases. */
export async function rehearseCollectionBackup(input:unknown){
  const backup=await verifyPortableCollectionBackup(input)
  const name='japanese-study-collection-rehearsal-'+crypto.randomUUID()
  const settingsName='japanese-study-settings-rehearsal-'+crypto.randomUUID()
  let repo:Awaited<ReturnType<typeof openIndexedDbRepository<RepositoryRecords>>>|undefined
  let settings:Awaited<ReturnType<typeof openIndexedDbSettingsRepository>>|undefined
  const cleanup=async()=>{
    repo?.close();settings?.close()
    const result=await Promise.allSettled([deleteRehearsal(name),...(backup.version===3?[deleteRehearsal(settingsName)]:[])])
    if(result.some(r=>r.status==='rejected'))throw new Error('Disposable rehearsal database cleanup failed. Close other tabs and retry.')
  }
  let result:Awaited<ReturnType<typeof rehearseFullCollection>>
  try{
    repo=await openIndexedDbRepository<RepositoryRecords>({name})
    repo.close()
    repo=await openIndexedDbRepository<RepositoryRecords>({name,existingOnly:true,fenceSharedFolders:true})
    if(backup.version===3)settings=await openIndexedDbSettingsRepository(LOCAL_USER_ID,{name:settingsName})
    result=await rehearseFullCollection(repo,settings?.recovery,backup)
  }catch(error){
    await cleanup().catch(cleanupError=>{throw new AggregateError([error,cleanupError],'Rehearsal and cleanup failed.')})
    throw error
  }
  await cleanup()
  return result
}
