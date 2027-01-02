import { openIndexedDbSettingsRepository, openLocalSettingsRepository, DOCUMENT_STORE, OPERATION_STORE } from '../repository/indexedDbSettingsRepository'
import type { UserSettingsConnection } from '../repository/indexedDbSettingsRepository'
import { verifySettingsPersistence, rejects, SETTINGS_CONTRACT_ASSERTIONS } from './settingsPersistenceTests'
import { idbRequest, transact } from '../../storage/repository/indexeddb/transactions'
import { verifyProfileEdits } from '../../profile/tests/profileEditTests'
import { initializeSettings } from '../repository/initializeSettings'
import { canonicalJson } from '../../storage/repository/indexeddb/requestDigest'

export async function runSettingsIndexedDbBrowserTests(){
  const name='settings-rehearsal-'+crypto.randomUUID()
  const connections:UserSettingsConnection[]=[]
  const open=async(owner:string)=>{
    const repo=await openIndexedDbSettingsRepository(owner,{name})
    connections.push(repo)
    return repo
  }
  let passed=0
  let cleanup:string
  const failures:string[]=[]
  const check=(label:string,value:boolean)=>{if(value)passed++;else failures.push(label)}
  try{
    const a=await open('user-a'),b=await open('user-b')
    const result=await verifySettingsPersistence(a,b,()=>open('user-a'))
    passed+=result.passed;failures.push(...result.failures)
    if(result.passed+result.failed!==SETTINGS_CONTRACT_ASSERTIONS)failures.push('Contract assertion count changed')
    const edits=await verifyProfileEdits(await open('profile-editor'),await open('profile-other'),()=>open('profile-editor'))
    passed+=edits.passed;failures.push(...edits.failures)
    const before=await a.settings.read('user-a','user')
    connections.forEach(connection=>connection.close())
    check('Closed adapter rejects further reads',await rejects(()=>a.settings.read('user-a','user'),'unavailable'))
    const reopened=await open('user-a')
    check('Durable settings after closing all connections',canonicalJson(await reopened.settings.read('user-a','user'))===canonicalJson(before))
    check('Hosted identity blocked at live entry point',await openLocalSettingsRepository({userId:'user-a',collectionId:'collection-a',mode:'authenticated'}).then(()=>false,()=>true))
    const raw=await idbRequest(indexedDB.open(name))
    try{
      await transact(raw,[DOCUMENT_STORE],'readwrite',async tx=>{
        await idbRequest(tx.objectStore(DOCUMENT_STORE).put({userId:'user-a',kind:'user',revision:'unsupported',document:{version:99,userId:'user-a',value:{}}}))
      })
      check('Unsupported document version fails on native read',await rejects(()=>reopened.settings.read('user-a','user'),'corrupt'))
      check('Native initialization refuses unsupported record',await rejects(()=>initializeSettings(reopened,'user-a',0,'UTC'),'corrupt'))
      const stored=await transact(raw,[DOCUMENT_STORE],'readonly',tx=>idbRequest(tx.objectStore(DOCUMENT_STORE).get(['user-a','user'])))
      check('Unsupported document left intact',stored.document.version===99&&stored.revision==='unsupported')
      await transact(raw,[DOCUMENT_STORE,OPERATION_STORE],'readwrite',async tx=>{
        // A malformed prior receipt must not be replayed or replaced.
        await idbRequest(tx.objectStore(OPERATION_STORE).put({userId:'user-a',kind:'user',operationId:'corrupt-receipt',revision:'bad',digest:'bad'}))
      })
      check('Malformed receipt fails closed',await rejects(()=>reopened.settings.commit({userId:'user-a',layer:'user',expectedRevision:'unsupported',operationId:'corrupt-receipt',document:before.document!}),'corrupt'))
    }finally{raw.close()}
  }catch(error){failures.push(String(error instanceof Error?error.stack:error))}
  finally{
    connections.forEach(connection=>connection.close())
    try{
      await new Promise<void>((resolve,reject)=>{
        const req=indexedDB.deleteDatabase(name)
        req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('Settings rehearsal cleanup blocked'))
      })
      cleanup='deleted'
    }catch(error){cleanup='failed';failures.push(String(error))}
  }
  return {passed,failed:failures.length,failures,cleanup}
}
