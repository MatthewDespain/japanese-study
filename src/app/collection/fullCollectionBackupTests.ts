import { createMemoryRepository } from '../../shared/storage/repository/tests/memoryRepository'
import type { MultiScopeStudyRepository, RepositoryRecords, RepositoryMutation } from '../../shared/storage/repository/contracts'
import { REPOSITORY_STORES, RepositoryError } from '../../shared/storage/repository/contracts'
import { canonicalJson, requestDigest } from '../../shared/storage/repository/indexeddb/requestDigest'
import { migrationFixture } from '../../features/vocabulary/storage/migration/tests/migrationFixture'
import { projectVocabularyRecords } from '../../features/vocabulary/storage/migration/vocabularyMigration'
import { LOCAL_USER_ID } from '../../shared/profile/domain/localProfile'
import { createUserDocumentPorts } from '../../shared/settings/repository/userDocumentPorts'
import { initializeSettings } from '../../shared/settings/repository/initializeSettings'
import { migratePreferences } from '../../shared/settings/integration/preferenceMigration'
import { createPreferenceRuntime } from '../../shared/settings/integration/preferenceRuntime'
import { memoryStore } from '../../shared/settings/tests/settingsPersistenceTests'
import { syntheticStorage } from '../../shared/settings/tests/preferenceIntegrationTests'
import { exportCollection, COLLECTION_RESTORE_CONFIRMATION } from './collectionBackup'
import { exportFullCollection, verifyPortableCollectionBackup, prepareFullCollectionRestore, restoreFullCollection, rehearseFullCollection } from './fullCollectionBackup'
import type { FullCollectionBackup } from './fullCollectionBackup'
import type { SettingsRecoveryRepository } from '../../shared/settings/repository/settingsRecoveryRepository'

type Repo=MultiScopeStudyRepository<RepositoryRecords>
type Ports=ReturnType<typeof createUserDocumentPorts>
const owner=LOCAL_USER_ID, now=1797900000000
const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const memoryPorts=async()=>createUserDocumentPorts(memoryStore().store,owner)
export async function runFullCollectionBackupTests(makeRepo:()=>Promise<Repo>=async()=>createMemoryRepository<RepositoryRecords>(),makePorts:()=>Promise<Ports>=memoryPorts){
  let passed=0
  const failures:string[]=[]
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else failures.push(label)}
  const rejects=async(fn:()=>unknown,contains='')=>{try{await fn();return false}catch(error){return String(error).includes(contains)}}
  const fixture=migrationFixture()
  // A persisted entry from before the taxonomy reorder/rename is not corrupt.
  const storedPos='Counter, Noun, 5-dan Verb, Adjective'
  fixture.vocabulary.words[0].partOfSpeech=storedPos
  const data=projectVocabularyRecords(fixture.vocabulary,fixture.folders)
  const scope=(feature:string)=>({collectionId:owner,feature})
  async function seed(full:boolean){
    const repo=await makeRepo(),ports=await makePorts()
    const marker={id:'study' as const,reviewDaysPresent:false,sharedFolderVersion:1,sourceDigest:'a'.repeat(64)}
    await repo.commit({scope:scope('folders'),operationId:'folders',expectedRevision:null,mutations:[{store:'settings',kind:'insert',record:marker},...(full?data.folders.map(record=>({store:'folders',kind:'insert',record}) as const):[])]})
    await repo.commit({scope:scope('vocabulary'),operationId:'vocab',expectedRevision:null,mutations:REPOSITORY_STORES.filter(s=>s!=='folders'&&(full||s==='settings')).flatMap(store=>data[store].map(record=>({store,kind:'insert',record}) as RepositoryMutation<RepositoryRecords>))})
    const initial=await initializeSettings(ports,owner,full?now:now+1000,'UTC')
    await migratePreferences(ports.settings,owner)
    if(full){
      const p=initial.profile.document!,u=initial.user.document!
      await ports.profile.commit({userId:owner,expectedRevision:initial.profile.revision,operationId:'name',document:{...p,profile:{...p.profile,displayName:'Japanese student',updatedAt:now+10}}})
      await ports.settings.commit({userId:owner,layer:'user',expectedRevision:initial.user.revision,operationId:'goal',document:{...u,value:{...u.value,goals:{dailyCards:40,weeklyDays:6}}}})
      const d=await ports.settings.read(owner,'device'),s=await ports.settings.read(owner,'session')
      await ports.settings.commit({userId:owner,layer:'device',expectedRevision:d.revision,operationId:'width',document:{...d.document!,value:{...d.document!.value,appearance:{folderWidth:340}}}})
      await ports.settings.commit({userId:owner,layer:'session',expectedRevision:s.revision,operationId:'view',document:{...s.document!,value:{...s.document!.value,folders:{flaggedOnly:true}}}})
    }
    return {repo,ports}
  }
  const a=await seed(true),b=await seed(false)
  const exported=await exportFullCollection(a.repo,a.ports.recovery,true,now)
  const source=exported.backup
  const portable=(await exportFullCollection(a.repo,a.ports.recovery,false,now)).backup
  const legacy=(await exportCollection(a.repo,now)).backup
  check('Full V3 includes four docs',source.version===3&&Object.values(source.settings).every(Boolean))
  check('Study scopes unchanged',eq(source.scopes,legacy.scopes))
  check('Historical POS spelling and order remain exact in V3 and V2 exports',eq(source.scopes.vocabulary.entries,data.entries)&&eq(legacy.scopes.vocabulary.entries,data.entries))
  check('Export does not rewrite the live vocabulary',eq((await a.repo.read(scope('vocabulary'),'entries',{kind:'keys',ids:['word-z']})).records,data.entries))
  check('Account settings included',source.settings.profile?.profile.displayName==='Japanese student'&&source.settings.user?.value.goals.dailyCards===40)
  check('Local layers optional',portable.settings.device===null&&portable.settings.session===null&&!!portable.settings.profile&&!!portable.settings.user)
  check('V3 JSON roundtrip',eq(await verifyPortableCollectionBackup(JSON.parse(JSON.stringify(source))),source))
  check('V2 accepted',eq(await verifyPortableCollectionBackup(legacy),legacy))
  check('Tampered profile rejected',await rejects(()=>verifyPortableCollectionBackup({...source,settings:{...source.settings,profile:null}})))
  async function altered(fn:(b:FullCollectionBackup)=>void){
    const copy=structuredClone(source);fn(copy)
    const {sha256,...payload}=copy;void sha256
    return {...payload,sha256:await requestDigest(canonicalJson(payload))}
  }
  const foreign=await altered(b=>{b.settings.user={...b.settings.user!,userId:'foreign'}})
  check('Rechecks owner even when checksum valid',await rejects(()=>verifyPortableCollectionBackup(foreign)))
  const invalid=await altered(b=>{b.settings.user!.value.goals.dailyCards=-1})
  check('Rechecks values even when checksum valid',await rejects(()=>verifyPortableCollectionBackup(invalid)))
  const missing=await altered(b=>{b.settings.profile=null})
  check('Requires account documents',await rejects(()=>verifyPortableCollectionBackup(missing)))
  const invalidPos=await altered(b=>{Object.assign(b.scopes.vocabulary.entries[0],{partOfSpeech:42})})
  check('Non-string stored POS still rejected',await rejects(()=>verifyPortableCollectionBackup(invalidPos)))
  const missingPos=await altered(b=>{Reflect.deleteProperty(b.scopes.vocabulary.entries[0],'partOfSpeech')})
  check('Missing stored POS still rejected',await rejects(()=>verifyPortableCollectionBackup(missingPos),'partOfSpeech'))
  const changedField=await altered(b=>{Object.assign(b.scopes.vocabulary.entries[0],{furigana:null})})
  check('Unrelated normalization still refused with field diagnostic',await rejects(()=>verifyPortableCollectionBackup(changedField),'fields: furigana'))
  const orphan=await altered(b=>{b.scopes.vocabulary.cards=[]})
  check('Rechecks study integrity',await rejects(()=>verifyPortableCollectionBackup(orphan)))
  const old=await b.ports.recovery.capture(owner)
  const preview=await prepareFullCollectionRestore(b.repo,b.ports.recovery,source)
  check('Preview is read only',eq(await b.ports.recovery.capture(owner),old))
  check('Safety includes exact current settings',eq(preview.safetyBackup.settings,old.documents))
  check('Preview describes replacement',preview.settingsChanges.profile==='Replace'&&preview.settingsChanges.user==='Replace')
  check('Rejects incorrect confirmation',await rejects(()=>restoreFullCollection(b.repo,b.ports.recovery,source,preview,preview.safetyBackup,'wrong')))
  check('Rejects incorrect safety file',await rejects(()=>restoreFullCollection(b.repo,b.ports.recovery,source,preview,source,COLLECTION_RESTORE_CONFIRMATION)))
  const d=await b.ports.settings.read(owner,'device')
  await b.ports.settings.commit({userId:owner,layer:'device',expectedRevision:d.revision,operationId:'stale',document:d.document!})
  const before=await exportCollection(b.repo,now)
  check('Stale settings guard before study writes',await rejects(()=>restoreFullCollection(b.repo,b.ports.recovery,source,preview,preview.safetyBackup,COLLECTION_RESTORE_CONFIRMATION),'Settings changed')&&eq(await exportCollection(b.repo,now),before))
  const fresh=await prepareFullCollectionRestore(b.repo,b.ports.recovery,source)
  let attempts=0
  const ambiguous:SettingsRecoveryRepository={capture:id=>b.ports.recovery.capture(id),restore:async req=>{const receipt=await b.ports.recovery.restore(req);if(++attempts===1)throw new RepositoryError('unknown-outcome','Lost receipt');return receipt}}
  const result=await restoreFullCollection(b.repo,ambiguous,source,fresh,fresh.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)
  const restored=await b.ports.recovery.capture(owner)
  check('Ambiguous settings receipt retried',attempts===2&&result.settings==='verified')
  check('All documents restored exactly',eq(restored.documents,source.settings))
  check('Recovery epoch changed',restored.revisions.epoch!==old.revisions.epoch)
  check('Study exact readback',eq((await exportCollection(b.repo,now)).backup.scopes,source.scopes))
  check('Foreign owner capture rejected',await rejects(()=>b.ports.recovery.capture('foreign')))
  const c=await seed(false),cBefore=await c.ports.recovery.capture(owner)
  const portablePreview=await prepareFullCollectionRestore(c.repo,c.ports.recovery,portable)
  check('Portable source still creates full safety',Object.values(portablePreview.safetyBackup.settings).every(Boolean))
  await restoreFullCollection(c.repo,c.ports.recovery,portable,portablePreview,portablePreview.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)
  const cAfter=await c.ports.recovery.capture(owner)
  check('Portable preserves device and session',eq(cAfter.documents.device,cBefore.documents.device)&&eq(cAfter.documents.session,cBefore.documents.session)&&eq(cAfter.documents.user,source.settings.user))
  const legacyPreview=await prepareFullCollectionRestore(c.repo,c.ports.recovery,legacy)
  check('Legacy preview preserves all settings',Object.values(legacyPreview.settingsChanges).every(v=>v==='Preserve destination'))
  await restoreFullCollection(c.repo,c.ports.recovery,legacy,legacyPreview,legacyPreview.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)
  check('Legacy restore leaves settings and revisions unchanged',eq(await c.ports.recovery.capture(owner),cAfter))
  check('Full rehearsal exact digest',(await rehearseFullCollection(await makeRepo(),(await makePorts()).recovery,source)).sha256===source.sha256)
  check('Portable rehearsal exact digest',(await rehearseFullCollection(await makeRepo(),(await makePorts()).recovery,portable)).sha256===portable.sha256)
  const e=await seed(false),ePreview=await prepareFullCollectionRestore(e.repo,e.ports.recovery,source)
  const eBefore=await e.ports.recovery.capture(owner)
  const fails:SettingsRecoveryRepository={capture:id=>e.ports.recovery.capture(id),restore:async()=>{throw new RepositoryError('quota','Simulated quota')}}
  check('Partial restore explicitly reported',await rejects(()=>restoreFullCollection(e.repo,fails,source,ePreview,ePreview.safetyBackup,COLLECTION_RESTORE_CONFIRMATION),'PARTIAL RESTORE'))
  check('Failed settings preserved and study restored',eq(await e.ports.recovery.capture(owner),eBefore)&&eq((await exportCollection(e.repo,now)).backup.scopes,source.scopes))
  const rollback=await prepareFullCollectionRestore(e.repo,e.ports.recovery,ePreview.safetyBackup)
  await restoreFullCollection(e.repo,e.ports.recovery,ePreview.safetyBackup,rollback,rollback.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)
  check('Original safety restores pre-failure state',eq((await exportCollection(e.repo,now)).backup.scopes,ePreview.safetyBackup.scopes)&&eq((await e.ports.recovery.capture(owner)).documents,eBefore.documents))
  const journal=syntheticStorage()
  const layers=await migratePreferences(a.ports.settings,owner)
  const runtime=createPreferenceRuntime(a.ports.settings,owner,source.settings.user!.value,layers,journal)
  runtime.setItem('japanese-study-vocabulary-library-row-height-v1','80')
  const copiedJournal=syntheticStorage(journal.snapshot())
  await runtime.flush()
  const resumed=createPreferenceRuntime(b.ports.settings,owner,restored.documents.user!.value,await migratePreferences(b.ports.settings,owner),copiedJournal,restored.revisions.epoch)
  await resumed.flush()
  check('Pre-restore journal cannot overwrite restored values',Object.keys(copiedJournal.snapshot()).length===0&&eq(await b.ports.recovery.capture(owner),restored))
  return {passed,failed:failures.length,failures}
}
export async function runFullCollectionMemoryTests(){
  const result=await runFullCollectionBackupTests()
  const memory=memoryStore(),ports=createUserDocumentPorts(memory.store,owner)
  await initializeSettings(ports,owner,now,'UTC')
  await migratePreferences(ports.settings,owner)
  const before=await ports.recovery.capture(owner)
  const documents=structuredClone(before.documents)
  documents.user!.value.goals.dailyCards=99
  const request={userId:owner,operationId:'atomic-recovery',expected:before.revisions,documents}
  memory.fail(true)
  try{await ports.recovery.restore(request)}catch(error){if(error instanceof RepositoryError&&error.code==='quota'&&eq(await ports.recovery.capture(owner),before))result.passed++;else result.failures.push('Atomic recovery rollback failed')}
  memory.fail(false)
  const receipt=await ports.recovery.restore(request),after=await ports.recovery.capture(owner)
  const replay=await ports.recovery.restore(request)
  if(replay.replayed&&replay.revision===receipt.revision&&eq(await ports.recovery.capture(owner),after))result.passed++;else result.failures.push('Atomic recovery receipt replay failed')
  return {...result,failed:result.failures.length}
}
