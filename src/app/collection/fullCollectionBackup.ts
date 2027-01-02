import { LOCAL_USER_ID } from '../../shared/profile/domain/localProfile'
import { isTimestamp } from '../../shared/profile/domain/profileValidation'
import { RepositoryError } from '../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository, RepositoryRecords } from '../../shared/storage/repository/contracts'
import { canonicalJson, requestDigest } from '../../shared/storage/repository/indexeddb/requestDigest'
import { validateRecoveryDocuments, RECOVERY_DOCUMENT_KINDS } from '../../shared/settings/repository/settingsRecoveryRepository'
import type { RecoveryDocuments, SettingsRecoveryRepository, SettingsRecoverySnapshot, SettingsRecoveryRequest } from '../../shared/settings/repository/settingsRecoveryRepository'
import { record } from '../../shared/settings/validation/valueValidation'
import { exportCollection, prepareCollectionRestore, restoreCollection, verifyCollectionBackup, rehearseCollectionInEmptyRepository, COLLECTION_RESTORE_CONFIRMATION } from './collectionBackup'
import type { CollectionBackup, CollectionRestorePreview } from './collectionBackup'

export const FULL_COLLECTION_BACKUP_VERSION=3 as const
type Repo=MultiScopeStudyRepository<RepositoryRecords>
const owner=LOCAL_USER_ID
const equal=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const assert=(ok:unknown,message:string)=>{if(!ok)throw new Error(message)}
export interface FullCollectionBackup {
  format:'japanese-study-collection'
  version:typeof FULL_COLLECTION_BACKUP_VERSION
  createdAt:number
  scopes:CollectionBackup['scopes']
  settings:RecoveryDocuments
  sha256:string
}
export type PortableCollectionBackup=CollectionBackup|FullCollectionBackup
function requireAccount(documents:RecoveryDocuments){
  assert(documents.profile&&documents.user,'Backup requires a valid profile and account settings.')
}
function requireInitialized(snapshot:SettingsRecoverySnapshot){
  assert(RECOVERY_DOCUMENT_KINDS.every(kind=>snapshot.documents[kind]!==null),'Open the normal Japanese Study website first to initialize all settings documents.')
}
async function seal(study:Pick<CollectionBackup,'scopes'|'createdAt'>,settings:RecoveryDocuments):Promise<FullCollectionBackup>{
  const payload={format:'japanese-study-collection' as const,version:FULL_COLLECTION_BACKUP_VERSION,createdAt:study.createdAt,scopes:study.scopes,settings}
  return {...payload,sha256:await requestDigest(canonicalJson(payload))}
}
/** Existing study-only envelope is preserved exactly in the original v1/v2
 * verifier. V3 uses the same logical scopes, plus independently validated
 * settings documents, all bound by the one outer checksum. */
async function studyBackup(source:PortableCollectionBackup):Promise<CollectionBackup>{
  if(source.version!==3)return source
  const payload={format:source.format,version:2 as const,createdAt:source.createdAt,scopes:source.scopes}
  return verifyCollectionBackup({...payload,sha256:await requestDigest(canonicalJson(payload))})
}
export async function verifyPortableCollectionBackup(input:unknown):Promise<PortableCollectionBackup>{
  if(record(input).version!==3)return verifyCollectionBackup(input)
  const data=record(structuredClone(input))
  assert(Object.keys(data).sort().join()==='createdAt,format,scopes,settings,sha256,version','Invalid V3 backup envelope.')
  const backup=data as unknown as FullCollectionBackup
  assert(backup.format==='japanese-study-collection'&&isTimestamp(backup.createdAt),'Invalid V3 format or timestamp.')
  const {sha256,...payload}=backup
  assert(sha256===await requestDigest(canonicalJson(payload)),'Backup checksum does not match.')
  const docs=validateRecoveryDocuments(backup.settings,owner)
  requireAccount(docs)
  await studyBackup(backup)
  return backup
}
export function describeBackupSettings(backup:PortableCollectionBackup){
  if(backup.version!==3)return 'No profile or settings included; destination settings are preserved.'
  return RECOVERY_DOCUMENT_KINDS.map(kind=>kind+': '+(backup.settings[kind]?'included':'omitted')).join('\n')
}
async function captureStable<T>(recovery:SettingsRecoveryRepository,work:()=>Promise<T>){
  const before=await recovery.capture(owner)
  requireInitialized(before)
  const result=await work()
  const after=await recovery.capture(owner)
  assert(equal(before,after),'Settings changed during capture. Close other website tabs and retry.')
  return {snapshot:before,result}
}
export async function exportFullCollection(repo:Repo,recovery:SettingsRecoveryRepository,includeLocal=true,now=Date.now()){
  const {snapshot,result}=await captureStable(recovery,()=>exportCollection(repo,now))
  const documents={...snapshot.documents,...(includeLocal?{}:{device:null,session:null})}
  requireAccount(documents)
  const backup=await seal(result.backup,documents)
  await verifyPortableCollectionBackup(backup)
  return {backup,studyRevisions:result.revisions,settingsRevisions:snapshot.revisions}
}
export interface FullCollectionRestorePreview {
  sourceDigest:string
  safetyBackup:FullCollectionBackup
  study:CollectionRestorePreview
  settingsRevisions:SettingsRecoverySnapshot['revisions']
  settingsChanges:Record<string,string>
}
export async function prepareFullCollectionRestore(repo:Repo,recovery:SettingsRecoveryRepository,input:unknown):Promise<FullCollectionRestorePreview>{
  const source=await verifyPortableCollectionBackup(input)
  const studySource=await studyBackup(source)
  const {snapshot,result:study}=await captureStable(recovery,()=>prepareCollectionRestore(repo,studySource))
  const safetyBackup=await seal(study.safetyBackup,snapshot.documents)
  await verifyPortableCollectionBackup(safetyBackup)
  const settingsChanges=Object.fromEntries(RECOVERY_DOCUMENT_KINDS.map(kind=>[kind,source.version!==3||source.settings[kind]===null?'Preserve destination':equal(snapshot.documents[kind],source.settings[kind])?'Unchanged':'Replace']))
  return {sourceDigest:source.sha256,safetyBackup,study,settingsRevisions:snapshot.revisions,settingsChanges}
}
async function applyRecovery(recovery:SettingsRecoveryRepository,request:SettingsRecoveryRequest){
  try{return await recovery.restore(request)}
  catch(error){
    if(!(error instanceof RepositoryError)||error.code!=='unknown-outcome')throw error
    // Never create a new operation on an ambiguous outcome.
    return recovery.restore(request)
  }
}
export async function restoreFullCollection(repo:Repo,recovery:SettingsRecoveryRepository,input:unknown,preview:FullCollectionRestorePreview,savedSafety:unknown,confirmation:string,assertAuthority:()=>Promise<void>=async()=>{}){
  assert(confirmation===COLLECTION_RESTORE_CONFIRMATION,'Explicit restore confirmation required.')
  const source=await verifyPortableCollectionBackup(input)
  const safety=await verifyPortableCollectionBackup(savedSafety)
  assert(source.sha256===preview.sourceDigest,'Restore source changed.')
  assert(safety.version===3&&safety.sha256===preview.safetyBackup.sha256,'Reselect the exact V3 safety backup.')
  if(safety.version!==3)throw new Error('V3 safety backup required.')
  const current=await recovery.capture(owner)
  requireInitialized(current)
  assert(equal(current.revisions,preview.settingsRevisions)&&equal(current.documents,safety.settings),'Settings changed since preview. Prepare again.')
  const sourceStudy=await studyBackup(source),safetyStudy=await studyBackup(safety)
  assert(safetyStudy.sha256===preview.study.safetyBackup.sha256,'Safety study backup differs from preview.')
  await assertAuthority()
  // Independent atomic databases: no browser transaction spans both. Do the
  // study transaction first; if verification fails do not touch preferences.
  let study:Awaited<ReturnType<typeof restoreCollection>>
  try{
    study=await restoreCollection(repo,sourceStudy,preview.study,safetyStudy,confirmation,assertAuthority)
  }catch(error){
    throw new Error('Study restore did not complete verification; settings were not attempted. Inspect current study data before retrying. '+String(error),{cause:error})
  }
  if(source.version!==3)return {...study,settings:'preserved' as const}
  try{
    const request:SettingsRecoveryRequest={userId:owner,operationId:'full-restore:'+crypto.randomUUID(),expected:current.revisions,documents:source.settings}
    await applyRecovery(recovery,request)
    const restored=await recovery.capture(owner)
    for(const kind of RECOVERY_DOCUMENT_KINDS)
      assert(equal(restored.documents[kind],source.settings[kind]??current.documents[kind]),'Settings readback differs: '+kind)
    await assertAuthority()
    return {...study,settings:'verified' as const}
  }catch(error){
    throw new Error('PARTIAL RESTORE: study replacement verified, but settings restore was not verified. Keep the original safety backup. Inspect both databases; prepare a fresh preview to retry the source or restore the original safety backup. '+String(error),{cause:error})
  }
}
export async function rehearseFullCollection(repo:Repo,recovery:SettingsRecoveryRepository|undefined,input:unknown){
  const source=await verifyPortableCollectionBackup(input)
  const study=await studyBackup(source)
  await rehearseCollectionInEmptyRepository(repo,study)
  if(source.version!==3)return {version:source.version,sha256:source.sha256}
  if(!recovery)throw new Error('V3 rehearsal requires an isolated settings repository.')
  const before=await recovery.capture(owner)
  assert(Object.values(before.revisions).every(revision=>revision===null),'Settings rehearsal requires a wholly uninitialized owner.')
  await applyRecovery(recovery,{userId:owner,operationId:'rehearsal:'+crypto.randomUUID(),expected:before.revisions,documents:source.settings})
  const readback=await recovery.capture(owner)
  const studyReadback=(await exportCollection(repo,source.createdAt)).backup
  const full=await seal(studyReadback,readback.documents)
  assert(equal(full,source),'V3 rehearsal did not reproduce the original backup exactly.')
  return {version:source.version,sha256:source.sha256}
}
