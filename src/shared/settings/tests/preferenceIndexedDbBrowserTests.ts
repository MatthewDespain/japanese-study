import { openIndexedDbSettingsRepository } from '../repository/indexedDbSettingsRepository'
import type { UserSettingsConnection } from '../repository/indexedDbSettingsRepository'
import { verifyPreferenceIntegration, PREFERENCE_CONTRACT_ASSERTIONS } from './preferenceIntegrationTests'
import { migratePreferences } from '../integration/preferenceMigration'
import { canonicalJson } from '../../storage/repository/indexeddb/requestDigest'

export async function runPreferenceIndexedDbBrowserTests(){
  const name='preferences-rehearsal-'+crypto.randomUUID()
  const connections:UserSettingsConnection[]=[]
  const open=async(owner:string)=>{
    const conn=await openIndexedDbSettingsRepository(owner,{name})
    connections.push(conn)
    return conn
  }
  let passed=0
  let cleanup:string
  const failures:string[]=[]
  try{
    const a=await open('user-a')
    const result=await verifyPreferenceIntegration(a.settings,'user-a')
    passed+=result.passed;failures.push(...result.failures)
    if(result.passed+result.failed!==PREFERENCE_CONTRACT_ASSERTIONS)failures.push('Unexpected integration assertion count')
    const before=await migratePreferences(a.settings,'user-a')
    a.close()
    const reopened=await open('user-a')
    const restored=await migratePreferences(reopened.settings,'user-a')
    if(canonicalJson(restored)===canonicalJson(before))passed++
    else failures.push('Reopening database did not restore preferences')
    const b=await open('user-b')
    const other=await migratePreferences(b.settings,'user-b')
    if(other.device.appearance.folderWidth===undefined&&other.session.folders.selectedIds===undefined&&restored.device.appearance.folderWidth===348)passed++
    else failures.push('Independent owner received another user preferences')
  }catch(error){failures.push(String(error instanceof Error?error.stack:error))}
  finally{
    connections.forEach(conn=>conn.close())
    try{
      await new Promise<void>((resolve,reject)=>{
        const request=indexedDB.deleteDatabase(name)
        request.onsuccess=()=>resolve();request.onerror=()=>reject(request.error);request.onblocked=()=>reject(new Error('Preference rehearsal cleanup blocked'))
      })
      cleanup='deleted'
    }catch(error){cleanup='failed';failures.push(String(error))}
  }
  return {passed,failed:failures.length,failures,cleanup}
}
