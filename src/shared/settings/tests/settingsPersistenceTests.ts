import { RepositoryError } from '../../storage/repository/contracts'
import type { RepositoryErrorCode } from '../../storage/repository/contracts'
import { canonicalJson } from '../../storage/repository/indexeddb/requestDigest'
import { createDefaultSettings } from '../defaults/settingsDefaults'
import { createDefaultProfile } from '../../profile/domain/profileValidation'
import { normalizeDeviceSettings, normalizeSessionSettings } from '../validation/settingsValidation'
import { createUserDocumentPorts } from '../repository/userDocumentPorts'
import { initializeSettings } from '../repository/initializeSettings'
import type { SettingsPorts } from '../repository/initializeSettings'
import type { DocumentStore, DocumentKey, DocumentTransaction } from '../repository/documentTransactions'
import type { SettingsWrite } from '../repository/settingsRepository'
import { appearanceDraft, prepareAppearanceEdit, saveAppearanceEdit } from '../repository/appearanceEdits'
import { resolveSettings } from '../resolution/resolveSettings'

export const SETTINGS_CONTRACT_ASSERTIONS=47
const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
export async function rejects(fn:()=>unknown,code:RepositoryErrorCode){
  try{await fn();return false}catch(error){return error instanceof RepositoryError&&error.code===code}
}

/** Same acceptance contract applied to memory and native IndexedDB adapters. */
export async function verifySettingsPersistence(a:SettingsPorts,b:SettingsPorts,reopen:()=>Promise<SettingsPorts>){
  let passed=0
  const failures:string[]=[]
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else failures.push(label)}
  const id='user-a',other='user-b',now=1797900000000
  const settings=()=>a.settings.read(id,'user')
  check('Absent settings distinguished from defaults',eq(await settings(),{revision:null,document:null}))
  check('Absent profile distinguished from defaults',eq(await a.profile.read(id),{revision:null,document:null}))
  const initial=await initializeSettings(a,id,now,'America/New_York')
  check('Profile defaults initialized',eq(initial.profile.document?.profile,createDefaultProfile(id,now,'America/New_York')))
  check('Account defaults initialized',eq(initial.user.document?.value,createDefaultSettings()))
  check('Independent profile and settings revisions',!!initial.profile.revision&&!!initial.user.revision&&initial.profile.revision!==initial.user.revision)
  check('Device and session initially absent',initial.device.document===null&&initial.session.document===null)
  check('Initialization is idempotent',eq(await initializeSettings(a,id,now+1000,'UTC'),initial))
  check('Other user remains absent',(await b.settings.read(other,'user')).document===null)
  check('Foreign settings read refused',await rejects(()=>a.settings.read(other,'user'),'invalid-request'))
  check('Foreign profile read refused',await rejects(()=>a.profile.read(other),'invalid-request'))
  check('Settings read cannot access profile kind',await rejects(()=>a.settings.read(id,'profile' as 'user'),'invalid-request'))
  check('Settings commit rejects unknown layers',await rejects(()=>a.settings.commit({userId:id,layer:'profile' as 'user',expectedRevision:null,operationId:'invalid-kind',document:initial.user.document!}),'invalid-request'))
  const value=createDefaultSettings()
  value.goals={dailyCards:20,weeklyDays:5}
  value.appearance.theme='dark'
  const req:SettingsWrite<'user'>={userId:id,layer:'user',expectedRevision:initial.user.revision,operationId:'save',document:{version:1,userId:id,value}}
  const saved=await a.settings.commit(req)
  check('Write creates new revision',saved.revision!==initial.user.revision&&!saved.replayed)
  check('Read preserves explicitly saved values',eq((await settings()).document?.value,value))
  check('Profile unchanged by account settings write',eq(await a.profile.read(id),initial.profile))
  check('Exact replay is idempotent',eq(await a.settings.commit(req),{...saved,replayed:true}))
  check('Operation ID collision rejected',await rejects(()=>a.settings.commit({...req,document:{...req.document,value:createDefaultSettings()}}),'operation-id-reused'))
  check('Stale writer rejected',await rejects(()=>a.settings.commit({...req,operationId:'stale'}),'conflict'))
  check('Foreign write refused',await rejects(()=>a.settings.commit({...req,userId:other}),'invalid-request'))
  check('Foreign envelope refused',await rejects(()=>a.settings.commit({...req,document:{...req.document,userId:other}}),'invalid-request'))
  check('Invalid values rejected on write',await rejects(()=>a.settings.commit({...req,operationId:'invalid',expectedRevision:saved.revision,document:{...req.document,value:{...value,appearance:{...value.appearance,interfaceScale:999}}}}),'invalid-request'))
  check('Unknown schema version rejected',await rejects(()=>a.settings.commit({...req,document:{...req.document,version:2 as 1}}),'invalid-request'))
  check('Failed commits preserve data and revision',eq(await settings(),{revision:saved.revision,document:req.document}))
  const device=normalizeDeviceSettings({appearance:{theme:'light',folderWidth:320}})
  const deviceReceipt=await a.settings.commit({userId:id,layer:'device',expectedRevision:null,operationId:'save',document:{version:1,userId:id,value:device}})
  check('Device layer has independent receipt namespace',deviceReceipt.revision!==saved.revision)
  check('Device layer read back',eq((await a.settings.read(id,'device')).document?.value,device))
  const session=normalizeSessionSettings({practice:{grammar:{format:'typed',recall:'english'}},folders:{selectedIds:['folder-a']}})
  await a.settings.commit({userId:id,layer:'session',expectedRevision:null,operationId:'save',document:{version:1,userId:id,value:session}})
  check('Session layer read back',eq((await a.settings.read(id,'session')).document?.value,session))
  check('Device and session do not mutate user defaults',eq((await settings()).document?.value,value))
  const effective=resolveSettings(value,device,session).effective
  check('Resolved layers respect precedence',effective.appearance.theme==='dark'&&effective.appearance.folderWidth===320&&effective.practice.grammar.recall==='japanese'&&effective.goals.dailyCards===20)
  const p=initial.profile.document!
  const profileWrite={userId:id,expectedRevision:initial.profile.revision,operationId:'save',document:{...p,profile:{...p.profile,displayName:'Student',updatedAt:now+1000}}}
  const profileReceipt=await a.profile.commit(profileWrite)
  check('Profile update persists',(await a.profile.read(id)).document?.profile.displayName==='Student')
  check('Profile receipt replay',eq(await a.profile.commit(profileWrite),{...profileReceipt,replayed:true}))
  check('Profile creation date immutable',await rejects(()=>a.profile.commit({...profileWrite,operationId:'bad-date',expectedRevision:profileReceipt.revision,document:{...p,profile:{...p.profile,createdAt:now+1,updatedAt:now+1000}}}),'invalid-request'))
  check('Profile update time cannot regress',await rejects(()=>a.profile.commit({...profileWrite,operationId:'bad-time',expectedRevision:profileReceipt.revision,document:p}),'invalid-request'))
  const otherInitial=await initializeSettings(b,other,now,'UTC')
  check('Other owner gets independent defaults',eq(otherInitial.user.document?.value,createDefaultSettings()))
  await b.settings.commit({...req,userId:other,expectedRevision:otherInitial.user.revision,document:{...req.document,userId:other,value:createDefaultSettings()}})
  check('Same operation ID in other owner independent',eq((await settings()).document?.value,value))
  const fresh=await reopen()
  check('Reopened adapter restores user settings',eq(await fresh.settings.read(id,'user'),await settings()))
  check('Reopened adapter restores profile',eq(await fresh.profile.read(id),await a.profile.read(id)))
  check('Reopened adapter restores device and session',eq((await fresh.settings.read(id,'device')).document?.value,device)&&eq((await fresh.settings.read(id,'session')).document?.value,session))
  check('Reopened adapter preserves receipts',eq(await fresh.settings.commit(req),{...saved,replayed:true}))
  const races=await Promise.allSettled([a.settings.commit({...req,expectedRevision:saved.revision,operationId:'race-a'}),fresh.settings.commit({...req,expectedRevision:saved.revision,operationId:'race-b'})])
  check('Concurrent revision conflict allows one winner',races.filter(r=>r.status==='fulfilled').length===1&&races.some(r=>r.status==='rejected'&&r.reason instanceof RepositoryError&&r.reason.code==='conflict'))
  check('Old replay cannot overwrite newer revision',(await a.settings.commit(req)).replayed&&(await settings()).revision!==saved.revision)
  check('Reinitialization does not reset modified state',(await initializeSettings(a,id,now+5000,'UTC')).profile.document?.profile.displayName==='Student'&&(await settings()).document?.value.goals.dailyCards===20)
  const editBase=await settings()
  const draft={...appearanceDraft(editBase.document!.value.appearance),theme:'system' as const,interfaceScale:120,flashcardScale:140,sidebarWidth:245,flipAnimation:false}
  const plan=prepareAppearanceEdit(id,editBase,draft,'appearance')
  check('Appearance plan preserves non-appearance fields',!!plan&&eq(plan.document.value,{...editBase.document!.value,appearance:{...editBase.document!.value.appearance,...draft}}))
  check('Invalid scale rejected before repository write',await rejects(()=>prepareAppearanceEdit(id,editBase,{...draft,interfaceScale:200},'bad-appearance'),'invalid-request'))
  const deviceBefore=await a.settings.read(id,'device'),sessionBefore=await a.settings.read(id,'session')
  const edited=await saveAppearanceEdit(a.settings,id,editBase,draft,'appearance-save')
  check('Appearance commit verified and other layers unchanged',eq(edited.document,plan?.document)&&eq(await a.settings.read(id,'device'),deviceBefore)&&eq(await a.settings.read(id,'session'),sessionBefore))
  check('Identical appearance save performs no write',prepareAppearanceEdit(id,edited,draft,'no-op')===null&&eq(await saveAppearanceEdit(a.settings,id,edited,draft),edited))
  check('Stale appearance edit detects revision conflict',await rejects(()=>saveAppearanceEdit(a.settings,id,editBase,draft,'appearance-stale'),'conflict'))
  const restarted=await reopen()
  check('Appearance reload preserves user settings and other owner',eq(await restarted.settings.read(id,'user'),edited)&&eq((await b.settings.read(other,'user')).document?.value,createDefaultSettings()))
  return {passed,failed:failures.length,failures}
}

const documentKey=(key:DocumentKey)=>JSON.stringify([key.userId,key.kind])
const operationKey=(key:DocumentKey,operationId:string)=>JSON.stringify([key.userId,key.kind,operationId])
export function memoryStore(){
  let documents=new Map<string,unknown>(),operations=new Map<string,unknown>()
  let writes:Promise<unknown>=Promise.resolve()
  let fail=false
  const store:DocumentStore={
    async read(work){await writes.catch(()=>{});return work({getDocument:async key=>structuredClone(documents.get(documentKey(key)))})},
    write(work){
      const current=writes.catch(()=>{}).then(async()=>{
        const d=new Map(documents),o=new Map(operations)
        const tx:DocumentTransaction={
          getDocument:async key=>structuredClone(d.get(documentKey(key))),
          getOperation:async(key,op)=>structuredClone(o.get(operationKey(key,op))),
          putDocument:async row=>{d.set(documentKey(row),structuredClone(row))},
          addOperation:async row=>{if(fail)throw new RepositoryError('quota','Simulated quota');o.set(operationKey(row,row.operationId),structuredClone(row))},
        }
        const result=await work(tx)
        documents=d;operations=o
        return result
      })
      writes=current
      return current
    },
  }
  return {store,seed:(key:DocumentKey,row:unknown)=>documents.set(documentKey(key),row),fail:(value:boolean)=>{fail=value}}
}

export async function runSettingsPersistenceTests(){
  const memory=memoryStore(),a=createUserDocumentPorts(memory.store,'user-a'),b=createUserDocumentPorts(memory.store,'user-b')
  const result=await verifySettingsPersistence(a,b,async()=>createUserDocumentPorts(memory.store,'user-a'))
  let passed=result.passed
  const failures=result.failures
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else failures.push(label)}
  const key={userId:'user-a',kind:'user'} as const
  const initial=await a.settings.read('user-a','user')
  const request:SettingsWrite<'user'>={userId:'user-a',layer:'user',operationId:'rollback',expectedRevision:initial.revision,document:initial.document!}
  memory.fail(true)
  check('Receipt write failure aborts document write',await rejects(()=>a.settings.commit(request),'quota')&&eq(await a.settings.read('user-a','user'),initial))
  memory.fail(false)
  check('Retry after abort can succeed',!(await a.settings.commit(request)).replayed)
  memory.seed(key,{...key,revision:'old',document:{version:1,userId:key.userId,value:{appearance:{folderWidth:999}}}})
  check('Known-version partial preference document normalizes on read',(await a.settings.read(key.userId,'user')).document?.value.appearance.folderWidth===280)
  check('Normalized read does not advance revision',(await a.settings.read(key.userId,'user')).revision==='old')
  memory.seed(key,{...key,revision:'future',document:{version:99,userId:key.userId,value:{}}})
  check('Future document fails closed',await rejects(()=>a.settings.read(key.userId,'user'),'corrupt'))
  check('Initialization cannot replace future document',await rejects(()=>initializeSettings(a,key.userId,0,'UTC'),'corrupt'))
  check('Commit cannot overwrite unreadable document',await rejects(()=>a.settings.commit({...request,operationId:'future',expectedRevision:'future'}),'corrupt'))
  memory.seed(key,{...key,revision:'wrong-owner',document:{version:1,userId:'user-b',value:{}}})
  check('Corrupted foreign envelope fails closed',await rejects(()=>a.settings.read(key.userId,'user'),'corrupt'))
  memory.seed(key,{...key,revision:null,document:request.document})
  check('Corrupted revision fails closed',await rejects(()=>a.settings.read(key.userId,'user'),'corrupt'))
  const concurrent=memoryStore(),ports=createUserDocumentPorts(concurrent.store,'user-a')
  const [first,second]=await Promise.all([initializeSettings(ports,'user-a',0,'UTC'),initializeSettings(ports,'user-a',500,'UTC')])
  check('Concurrent default initialization converges',eq(first,second))
  return {passed,failed:failures.length,failures}
}
