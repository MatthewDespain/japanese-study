import { canonicalJson } from '../../storage/repository/indexeddb/requestDigest'
import { RepositoryError } from '../../storage/repository/contracts'
import { initializeSettings } from '../../settings/repository/initializeSettings'
import { createUserDocumentPorts } from '../../settings/repository/userDocumentPorts'
import { memoryStore, rejects } from '../../settings/tests/settingsPersistenceTests'
import { prepareProfileEdit, profileEditDraft, saveProfileEdit, validateProfileEdit } from '../repository/profileEdits'
import type { ProfileRepository,ProfileWrite } from '../repository/profileRepository'

type Ports=ReturnType<typeof createUserDocumentPorts>
const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
export async function verifyProfileEdits(a:Ports,b:Ports,reopen:()=>Promise<Ports>){
  const id='profile-editor',other='profile-other',now=2000000000000
  let passed=0
  const failures:string[]=[]
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else failures.push(label)}
  const initial=await initializeSettings(a,id,now,'UTC')
  await initializeSettings(b,other,now,'Asia/Tokyo')
  const original=initial.profile.document!
  await a.profile.commit({userId:id,expectedRevision:initial.profile.revision,operationId:'historical-profile',document:{...original,profile:{...original.profile,proficiency:'advanced',targetJlpt:'N2',avatarReference:'old-avatar',displayName:'Original'}}})
  const base=await a.profile.read(id),otherBefore=await b.recovery.capture(other),before=await a.recovery.capture(id)
  const valid={displayName:'  Japanese learner  ',timeZone:' Asia/Tokyo '}
  check('Draft uses saved fields',eq(profileEditDraft(base.document!.profile),{displayName:'Original',timeZone:'UTC'}))
  check('Valid draft normalized',eq(validateProfileEdit(valid).value,{displayName:'Japanese learner',timeZone:'Asia/Tokyo'})&&!Object.keys(validateProfileEdit(valid).errors).length)
  check('Blank optional name maps to null',validateProfileEdit({displayName:'   ',timeZone:'UTC'}).value.displayName===null)
  check('Overlong names are rejected, not truncated',!!validateProfileEdit({displayName:'x'.repeat(101),timeZone:'UTC'}).errors.displayName)
  check('Invalid and blank time zones are rejected',!!validateProfileEdit({displayName:'',timeZone:'Not/A_Zone'}).errors.timeZone&&!!validateProfileEdit({displayName:'',timeZone:''}).errors.timeZone)
  check('Offsets are not silently accepted as named time zones',!!validateProfileEdit({displayName:'',timeZone:'+05:00'}).errors.timeZone)
  check('Invalid draft cannot prepare a write',await rejects(()=>prepareProfileEdit(id,base,{displayName:'',timeZone:'Invalid'},now,'invalid'),'invalid-request'))
  check('Foreign profile plan refused',await rejects(()=>prepareProfileEdit(other,base,valid,now,'foreign'),'invalid-request'))
  check('Invalid timestamp refused',await rejects(()=>prepareProfileEdit(id,base,valid,-1,'invalid-time'),'invalid-request'))
  const plan=prepareProfileEdit(id,base,valid,now-100,'profile-update')!
  check('Plan pins revision and preserves timestamps',plan.expectedRevision===base.revision&&plan.document.profile.createdAt===now&&plan.document.profile.updatedAt===now)
  check('Unedited legacy fields and identity preserved',plan.document.profile.proficiency==='advanced'&&plan.document.profile.targetJlpt==='N2'&&plan.document.profile.avatarReference==='old-avatar'&&plan.document.profile.id===id&&plan.document.profile.language==='en')
  check('Planning is read only',eq(await a.recovery.capture(id),before))
  const saved=await saveProfileEdit(a.profile,id,base,valid,now+100,'save-profile')
  check('Confirmed saved profile is exact',saved.document?.profile.displayName==='Japanese learner'&&saved.document.profile.timeZone==='Asia/Tokyo'&&saved.document.profile.updatedAt===now+100&&saved.revision!==base.revision)
  const after=await a.recovery.capture(id)
  check('Only profile document and profile revision change',eq({...before.documents,profile:after.documents.profile},after.documents)&&eq({...before.revisions,profile:after.revisions.profile},after.revisions))
  check('Other owner isolated',eq(await b.recovery.capture(other),otherBefore))
  check('No-op does not commit or advance revision',eq(await saveProfileEdit(a.profile,id,saved,{displayName:' Japanese learner ',timeZone:'Asia/Tokyo'},now+200,'noop'),saved)&&eq(await a.recovery.capture(id),after))
  check('Stale real edit refused',await rejects(()=>saveProfileEdit(a.profile,id,base,{displayName:'Lost edit',timeZone:'UTC'},now+300,'stale'),'conflict'))
  check('Stale no-op refused',await rejects(()=>saveProfileEdit(a.profile,id,base,profileEditDraft(base.document!.profile),now+300,'stale-noop'),'conflict'))
  const opened=await reopen()
  check('Confirmed profile survives reopening',eq(await opened.profile.read(id),saved))
  let attempts:ProfileWrite[]=[]
  const ambiguous:ProfileRepository={read:owner=>opened.profile.read(owner),commit:async request=>{
    attempts=[...attempts,structuredClone(request)]
    const receipt=await opened.profile.commit(request)
    if(attempts.length===1)throw new RepositoryError('unknown-outcome','Simulated lost receipt')
    return receipt
  }}
  const cleared=await saveProfileEdit(ambiguous,id,saved,{displayName:'',timeZone:'UTC'},now+400,'clear-name')
  check('Uncertain first commit retried with exact same request',attempts.length===2&&eq(attempts[0],attempts[1]))
  check('Clearing name persists null without touching hidden fields',cleared.document?.profile.displayName===null&&cleared.document.profile.proficiency==='advanced'&&cleared.document.profile.targetJlpt==='N2')
  const unreadable:ProfileRepository={read:async()=>{throw new RepositoryError('unavailable','Read failure')},commit:request=>opened.profile.commit(request)}
  check('Committed but unreadable result does not report success',await rejects(()=>saveProfileEdit(unreadable,id,cleared,{displayName:'Verified later',timeZone:'UTC'},now+500,'verify-failed'),'unknown-outcome'))
  const latest=await opened.profile.read(id)
  check('Reload after uncertain readback returns actual committed data',latest.document?.profile.displayName==='Verified later')
  const unavailable:ProfileRepository={read:owner=>opened.profile.read(owner),commit:async()=>{throw new RepositoryError('quota','Simulated quota')}}
  check('Quota failure does not mutate saved data',await rejects(()=>saveProfileEdit(unavailable,id,latest,{displayName:'Not saved',timeZone:'UTC'},now+600,'quota'),'quota')&&eq(await opened.profile.read(id),latest))
  return {passed,failed:failures.length,failures}
}

export async function runProfileEditTests(){
  const memory=memoryStore()
  const result=await verifyProfileEdits(createUserDocumentPorts(memory.store,'profile-editor'),createUserDocumentPorts(memory.store,'profile-other'),async()=>createUserDocumentPorts(memory.store,'profile-editor'))
  result.failures.forEach(message=>console.error(message))
  return result
}
