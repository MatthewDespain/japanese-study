import { useEffect, useRef, useState } from 'react'
import { useActiveProfile } from '../../profile/context/activeProfileContext'
import { saveProfileEdit } from '../../profile/repository/profileEdits'
import type { ProfileEditDraft } from '../../profile/repository/profileEdits'
import { RepositoryError } from '../../storage/repository/contracts'
import { holdSettingsStudyLease } from '../integration/settingsRecoveryLease'
import { saveAppearanceEdit } from './appearanceEdits'
import type { AppearanceDraft } from './appearanceEdits'
import { updateLocalUserSettings } from '../integration/preferenceBridge'
import { initializeSettings } from './initializeSettings'
import { openLocalSettingsRepository } from './indexedDbSettingsRepository'

type State =
  | {status:'loading'}
  | {status:'ready';data:Awaited<ReturnType<typeof initializeSettings>>}
  | {status:'error';message:string}

/** Route-level settings hydration and explicit profile persistence. */
export function usePersistedSettings(){
  const profile=useActiveProfile()
  const [state,setState]=useState<State>({status:'loading'})
  const [attempt,setAttempt]=useState(0)
  const latest=useRef<Awaited<ReturnType<typeof initializeSettings>>|null>(null)
  useEffect(()=>{
    let disposed=false
    let close:(()=>void)|undefined
    void (async()=>{
      try{
        const repository=await openLocalSettingsRepository(profile)
        close=repository.close
        if(disposed){close();return}
        const data=await initializeSettings(repository,profile.userId,Date.now(),Intl.DateTimeFormat().resolvedOptions().timeZone)
        if(!disposed){latest.current=data;setState({status:'ready',data})}
      }catch(error){
        if(!disposed)setState({status:'error',message:error instanceof Error?error.message:'Could not load settings'})
      }finally{close?.()}
    })()
    return()=>{disposed=true;close?.()}
  },[profile,attempt])
  function retry(){
    latest.current=null
    setState({status:'loading'})
    setAttempt(previous=>previous+1)
  }
  async function saveProfile(draft:ProfileEditDraft){
    if(!latest.current)throw new RepositoryError('unavailable','Profile is not loaded.')
    const base=latest.current.profile
    // Keep the recovery guard until the explicit write and readback finish,
    // even if the Settings route has been left during the operation.
    const release=await holdSettingsStudyLease()
    let repository:Awaited<ReturnType<typeof openLocalSettingsRepository>>|undefined
    try{
      repository=await openLocalSettingsRepository(profile)
      const saved=await saveProfileEdit(repository.profile,profile.userId,base,draft)
      if(latest.current?.profile.revision===base.revision)latest.current={...latest.current,profile:saved}
      setState(current=>current.status==='ready'&&current.data.profile.revision===base.revision
        ?{status:'ready',data:{...current.data,profile:saved}}:current)
      return saved
    }finally{repository?.close();await release()}
  }
  async function saveAppearance(draft:AppearanceDraft){
    if(!latest.current)throw new RepositoryError('unavailable','Settings are not loaded.')
    const base=latest.current.user
    const release=await holdSettingsStudyLease()
    let repository:Awaited<ReturnType<typeof openLocalSettingsRepository>>|undefined
    try{
      repository=await openLocalSettingsRepository(profile)
      const saved=await saveAppearanceEdit(repository.settings,profile.userId,base,draft)
      if(latest.current?.user.revision===base.revision)latest.current={...latest.current,user:saved}
      if(saved.document)updateLocalUserSettings(saved.document.value)
      setState(current=>current.status==='ready'&&current.data.user.revision===base.revision
        ?{status:'ready',data:{...current.data,user:saved}}:current)
      return saved
    }finally{repository?.close();await release()}
  }
  return {state,retry,saveProfile,saveAppearance}
}
