import { useEffect, useState } from 'react'
import { useActiveProfile } from '../../profile/context/activeProfileContext'
import { initializeSettings } from './initializeSettings'
import { openLocalSettingsRepository } from './indexedDbSettingsRepository'

type State =
  | {status:'loading'}
  | {status:'ready';data:Awaited<ReturnType<typeof initializeSettings>>}
  | {status:'error';message:string}

/** Lazy route-level hydration; no settings database opened while rendering
 * the application shell or studying. Do not apply defaults to live controls
 * until the legacy preference integration checkpoint. */
export function usePersistedSettings(){
  const profile=useActiveProfile()
  const [state,setState]=useState<State>({status:'loading'})
  const [attempt,setAttempt]=useState(0)
  useEffect(()=>{
    let disposed=false
    let close:(()=>void)|undefined
    void (async()=>{
      try{
        const repository=await openLocalSettingsRepository(profile)
        close=repository.close
        if(disposed){close();return}
        const data=await initializeSettings(repository,profile.userId,Date.now(),Intl.DateTimeFormat().resolvedOptions().timeZone)
        if(!disposed)setState({status:'ready',data})
      }catch(error){
        if(!disposed)setState({status:'error',message:error instanceof Error?error.message:'Could not load settings'})
      }finally{close?.()}
    })()
    return()=>{disposed=true;close?.()}
  },[profile,attempt])
  function retry(){
    setState({status:'loading'})
    setAttempt(previous=>previous+1)
  }
  return {state,retry}
}
