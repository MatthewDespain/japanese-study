import { RepositoryError } from '../../storage/repository/contracts'
import { canonicalJson } from '../../storage/repository/indexeddb/requestDigest'
import { isTimestamp } from '../domain/profileValidation'
import type { UserProfile } from '../domain/profileTypes'
import type { ProfileReadResult, ProfileRepository, ProfileWrite } from './profileRepository'

export interface ProfileEditDraft { displayName:string;timeZone:string }
export type ProfileEditErrors=Partial<Record<keyof ProfileEditDraft,string>>
export function profileEditDraft(profile:UserProfile):ProfileEditDraft {
  return {displayName:profile.displayName??'',timeZone:profile.timeZone}
}

/** Editing is stricter than historical document decoding: never silently
 * replace an invalid name or time zone with a default. */
export function validateProfileEdit(draft:ProfileEditDraft){
  const displayName=draft.displayName.trim()
  const input=draft.timeZone.trim()
  const errors:ProfileEditErrors={}
  if(displayName.length>100)errors.displayName='Enter a display name of 100 characters or fewer.'
  let timeZone=''
  try{
    if(!input||/^[+-]/.test(input))throw new Error('Invalid named time zone')
    timeZone=new Intl.DateTimeFormat('en',{timeZone:input}).resolvedOptions().timeZone
  }catch{errors.timeZone='Enter a valid named time zone, such as America/New_York or UTC.'}
  return {errors,value:{displayName:displayName||null,timeZone}}
}

export function prepareProfileEdit(userId:string,base:ProfileReadResult,draft:ProfileEditDraft,now:number,operationId:string):ProfileWrite|null{
  if(!base.revision||!base.document||base.document.profile.id!==userId)
    throw new RepositoryError('invalid-request','The profile is missing or belongs to another user.')
  const {errors,value}=validateProfileEdit(draft)
  if(Object.keys(errors).length)throw new RepositoryError('invalid-request',Object.values(errors).join(' '))
  if(!isTimestamp(now))throw new RepositoryError('invalid-request','Invalid profile update timestamp.')
  const prior=base.document.profile
  if(value.displayName===prior.displayName&&value.timeZone===prior.timeZone)return null
  return {userId,expectedRevision:base.revision,operationId,document:{
    ...base.document,profile:{...prior,...value,updatedAt:Math.max(now,prior.updatedAt)}
  }}
}

/** Commit only the two edited fields, retaining the original document's
 * identity and non-editable fields. Retry only an identical uncertain request.
 * Never present a stale or unverified result as a successful save. */
export async function saveProfileEdit(repo:ProfileRepository,userId:string,base:ProfileReadResult,draft:ProfileEditDraft,now=Date.now(),operationId:string=crypto.randomUUID()):Promise<ProfileReadResult>{
  const request=prepareProfileEdit(userId,base,draft,now,operationId)
  if(!request){
    const current=await repo.read(userId)
    if(current.revision!==base.revision)throw new RepositoryError('conflict','Profile changed; reload before saving.')
    return current
  }
  let receipt
  try{receipt=await repo.commit(request)}
  catch(error){
    if(!(error instanceof RepositoryError)||error.code!=='unknown-outcome')throw error
    try{receipt=await repo.commit(request)}
    catch{throw new RepositoryError('unknown-outcome','The profile save could not be verified. Reload the profile before editing again.')}
  }
  let current
  try{current=await repo.read(userId)}
  catch{throw new RepositoryError('unknown-outcome','The profile save could not be verified. Reload the profile before editing again.')}
  if(current.revision!==receipt.revision)
    throw new RepositoryError('conflict','Profile changed after saving. Reload to see the latest version.')
  if(canonicalJson(current.document)!==canonicalJson(request.document))
    throw new RepositoryError('unknown-outcome','Saved profile verification failed. Reload the profile before editing again.')
  return current
}
