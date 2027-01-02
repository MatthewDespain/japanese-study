import { openIndexedDbRepository } from '../../shared/storage/repository/indexeddb/indexedDbRepository'
import type { RepositoryRecords } from '../../shared/storage/repository/contracts'
import { openIndexedDbSettingsRepository } from '../../shared/settings/repository/indexedDbSettingsRepository'
import { LOCAL_USER_ID } from '../../shared/profile/domain/localProfile'
import { runFullCollectionBackupTests } from './fullCollectionBackupTests'
import { holdSettingsStudyLease, withExclusiveRecoveryLease } from '../../shared/settings/integration/settingsRecoveryLease'

export async function runFullCollectionBackupBrowserTests(){
  const databases:string[]=[],connections:{close():void}[]=[]
  let result:Awaited<ReturnType<typeof runFullCollectionBackupTests>>
  try{
    result=await runFullCollectionBackupTests(async()=>{
      const name='s2e-study-test-'+crypto.randomUUID();databases.push(name)
      const first=await openIndexedDbRepository<RepositoryRecords>({name});first.close()
      const repo=await openIndexedDbRepository<RepositoryRecords>({name,existingOnly:true,fenceSharedFolders:true})
      connections.push(repo);return repo
    },async()=>{
      const name='s2e-settings-test-'+crypto.randomUUID();databases.push(name)
      const ports=await openIndexedDbSettingsRepository(LOCAL_USER_ID,{name});connections.push(ports);return ports
    })
    // Native lease contract: a study lease blocks recovery, then releases.
    const release=await holdSettingsStudyLease()
    let blocked=false
    try{await withExclusiveRecoveryLease(async()=>{})}catch{blocked=true}finally{await release()}
    if(blocked)result.passed++;else result.failures.push('Live application lease did not block recovery')
    let acquired=false
    await withExclusiveRecoveryLease(async()=>{acquired=true})
    if(acquired)result.passed++;else result.failures.push('Recovery lease not available after release')
    result.failed=result.failures.length
  }finally{
    connections.forEach(c=>c.close())
    await Promise.all(databases.map(name=>new Promise<void>((resolve,reject)=>{
      const request=indexedDB.deleteDatabase(name)
      request.onsuccess=()=>resolve()
      request.onerror=()=>reject(request.error)
      request.onblocked=()=>reject(new Error('Test cleanup blocked: '+name))
    })))
  }
  return {...result,cleanup:'deleted'}
}
