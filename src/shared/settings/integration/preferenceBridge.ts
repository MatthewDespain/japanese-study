import { applyAppearance } from '../appearance/appearanceRuntime'
import type { UserSettings } from '../domain/settingsTypes'
import type { ActiveProfile } from '../../profile/domain/profileTypes'
import { requireLocalProfile } from '../../profile/domain/localProfile'
import { openLocalSettingsRepository } from '../repository/indexedDbSettingsRepository'
import { initializeSettings } from '../repository/initializeSettings'
import { migratePreferences } from './preferenceMigration'
import { createPreferenceRuntime } from './preferenceRuntime'
import type { PreferenceRuntime } from './preferenceRuntime'
import { holdSettingsStudyLease } from './settingsRecoveryLease'
import { preferenceStorageKind } from './preferenceMapping'

let runtime:PreferenceRuntime|undefined
let opening:Promise<PreferenceRuntime>|undefined
let degraded=false
function storage(persistent:boolean){
  try{const host=typeof window!=='undefined'?window:globalThis;return persistent?host.localStorage:host.sessionStorage}catch{return undefined}
}
/** The application currently supports only the stable local profile. This
 * singleton is not an account-switching cache; an authenticated provider
 * must replace it with an identity-specific lifetime. */
export function startLocalPreferences(profile:ActiveProfile):Promise<PreferenceRuntime>{
  requireLocalProfile(profile)
  if(opening)return opening
  if(runtime)return Promise.resolve(runtime)
  opening=(async()=>{
    const release=await holdSettingsStudyLease()
    let ports:Awaited<ReturnType<typeof openLocalSettingsRepository>>|undefined
    try{
      ports=await openLocalSettingsRepository(profile)
      const initial=await initializeSettings(ports,profile.userId,Date.now(),Intl.DateTimeFormat().resolvedOptions().timeZone)
      if(!initial.user.document)throw new Error('Missing user settings')
      const legacyLocal=storage(true),legacySession=storage(false)
      if((!initial.device.document||!initial.session.document)&&(!legacyLocal||!legacySession))
        throw new Error('Legacy preference storage is unavailable; migration was not completed')
      const layers=await migratePreferences(ports.settings,profile.userId,legacyLocal,legacySession)
      const epoch=(await ports.recovery.capture(profile.userId)).revisions.epoch
      runtime=createPreferenceRuntime(ports.settings,profile.userId,initial.user.document.value,layers,storage(false),epoch)
      // Finish any interrupted writes before the first control is mounted.
      await runtime.flush()
      applyAppearance(initial.user.document.value.appearance)
      degraded=false
      const connection=ports
      const active=runtime
      // Discard a bfcache view after returning from recovery; never reapply its
      // old cache. A normal tab close releases the browser-held shared lock.
      window.addEventListener('pagehide',()=>{void active.flush().finally(()=>{connection.close();return release()})},{once:true})
      window.addEventListener('pageshow',event=>{if(event.persisted)window.location.reload()})
      return runtime
    }catch(error){ports?.close();runtime=undefined;window.addEventListener('pagehide',()=>{void release()},{once:true});window.addEventListener('pageshow',event=>{if(event.persisted)window.location.reload()});throw error}
  })().catch(error=>{degraded=true;throw error}).finally(()=>{opening=undefined})
  return opening
}

/** A compatibility-shaped synchronous port for the existing UI hooks.
 * Only allowlisted keys are accepted once the application is hydrated.
 * Standalone component rehearsals can still use their isolated browser
 * storage when they do not mount the application bootstrap. */
export const preferenceStorage:Pick<Storage,'getItem'|'setItem'>={
  getItem(key){
    if(runtime)return runtime.getItem(key)
    return storage(preferenceStorageKind(key)==='local')?.getItem(key)??null
  },
  setItem(key,value){
    if(runtime){runtime.setItem(key,value);return}
    if(degraded)throw new Error('Preferences are temporarily unavailable')
    storage(preferenceStorageKind(key)==='local')?.setItem(key,value)
  },
}

/** Called only after verified user settings persistence. No view document write. */
export function updateLocalUserSettings(value:UserSettings){
  runtime?.setUserSettings(value)
  applyAppearance(value.appearance)
}
