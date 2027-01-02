/** Shared by live application instances, exclusive for full recovery.
 * Separate from the study authority lock: holding a shared lease for the
 * application lifetime must not block ordinary study transactions. */
export const SETTINGS_RECOVERY_LOCK='japanese-study-settings-recovery'
export async function holdSettingsStudyLease():Promise<()=>Promise<void>>{
  if(!globalThis.navigator?.locks)return async()=>{}
  return new Promise((resolve,reject)=>{
    const held=navigator.locks.request(SETTINGS_RECOVERY_LOCK,{mode:'shared'},()=>{
      return new Promise<void>(release=>resolve(async()=>{release();await held}))
    })
    void held.catch(reject)
  })
}
export async function withExclusiveRecoveryLease<T>(work:()=>Promise<T>):Promise<T>{
  if(!globalThis.navigator?.locks)throw new Error('Collection recovery requires Web Locks on a secure origin.')
  return navigator.locks.request(SETTINGS_RECOVERY_LOCK,{mode:'exclusive',ifAvailable:true},async lock=>{
    if(!lock)throw new Error('Close all other Japanese Study website tabs before backing up or restoring.')
    return work()
  })
}
