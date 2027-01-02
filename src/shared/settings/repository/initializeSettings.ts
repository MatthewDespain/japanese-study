import { createDefaultProfile } from '../../profile/domain/profileValidation'
import { PROFILE_SCHEMA_VERSION } from '../../profile/domain/profileTypes'
import type { ProfileRepository } from '../../profile/repository/profileRepository'
import { RepositoryError } from '../../storage/repository/contracts'
import { createDefaultSettings } from '../defaults/settingsDefaults'
import { SETTINGS_SCHEMA_VERSION } from '../domain/settingsTypes'
import type { SettingsRepository } from './settingsRepository'

export interface SettingsPorts {
  profile: ProfileRepository
  settings: SettingsRepository
}
async function initialize<T extends {revision:string|null;document:unknown}>(read:()=>Promise<T>,create:()=>Promise<unknown>,initial:T):Promise<T>{
  if(initial.document!==null)return initial
  try { await create() }
  catch(error){
    // A different tab may have initialized the record first. Never replace it.
    if(!(error instanceof RepositoryError)||error.code!=='conflict')throw error
  }
  const result=await read()
  if(result.document===null)throw new RepositoryError('corrupt','Settings initialization did not produce a document')
  return result
}

/** Initializes only missing account documents. Existing documents and revisions
 * remain unchanged, even if a different tab initializes concurrently.
 * Distinct device and session records are optional until S.2D. */
export async function initializeSettings(ports:SettingsPorts,userId:string,now:number,timeZone:string,operationId:()=>string=()=>crypto.randomUUID()){
  const readProfile=()=>ports.profile.read(userId)
  const readUser=()=>ports.settings.read(userId,'user')
  // Complete all reads before creating any defaults. Invalid envelopes fail
  // closed instead of being mistaken for missing settings.
  const [initialProfile,initialUser,device,session]=await Promise.all([
    readProfile(),readUser(),ports.settings.read(userId,'device'),ports.settings.read(userId,'session'),
  ])
  const profile=await initialize(readProfile,()=>ports.profile.commit({
    userId,expectedRevision:null,operationId:operationId(),
    document:{version:PROFILE_SCHEMA_VERSION,profile:createDefaultProfile(userId,now,timeZone)},
  }),initialProfile)
  const user=await initialize(readUser,()=>ports.settings.commit({
    userId,layer:'user',expectedRevision:null,operationId:operationId(),
    document:{version:SETTINGS_SCHEMA_VERSION,userId,value:createDefaultSettings()},
  }),initialUser)
  return {profile,user,device,session}
}
