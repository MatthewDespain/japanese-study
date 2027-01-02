import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { useActiveProfile } from '../shared/profile/context/activeProfileContext'
import { startLocalPreferences } from '../shared/settings/integration/preferenceBridge'
import type { PreferenceRuntime } from '../shared/settings/integration/preferenceRuntime'
import { folderPanePreferences } from '../shared/folders/folderPanePreferences'
import { sharedFolderSelection } from '../shared/folders/sharedFolderViewState'

function PersistenceNotice({runtime}:{runtime:PreferenceRuntime}){
  const error=useSyncExternalStore(runtime.subscribe,runtime.getError,()=>null)
  useEffect(()=>{
    const flush=()=>{void runtime.flush()}
    window.addEventListener('pagehide',flush)
    return()=>window.removeEventListener('pagehide',flush)
  },[runtime])
  return error?<div className="page" role="alert"><p>Preferences could not be saved. {error}</p><button type="button" className="secondary-button" onClick={()=>void runtime.flush()}>Retry saving</button></div>:null
}
type State={status:'loading'}|{status:'ready';runtime:PreferenceRuntime}|{status:'error';message:string}
/** Hydrate before mounting preference consumers, so initial render cannot
 * overwrite a saved setting with a default. Keep study pages usable if
 * preference storage is unavailable; never modify legacy keys on failure. */
export default function PreferenceBootstrap({children}:{children:ReactNode}){
  const profile=useActiveProfile()
  const [state,setState]=useState<State>({status:'loading'})
  useEffect(()=>{
    let disposed=false
    void startLocalPreferences(profile).then(runtime=>{
      if(disposed)return
      folderPanePreferences.hydrate()
      sharedFolderSelection.hydrate()
      setState({status:'ready',runtime})
    },error=>{
      if(!disposed)setState({status:'error',message:error instanceof Error?error.message:'Unable to load preferences'})
    })
    return()=>{disposed=true}
  },[profile])
  if(state.status==='loading')return <div className="page" role="status">Loading preferences…</div>
  return <>
    {state.status==='error'&&<div className="page" role="alert"><p>Saved preferences are unavailable. Changes are temporary until you reload. {state.message}</p></div>}
    {state.status==='ready'&&<PersistenceNotice runtime={state.runtime}/>}
    {children}
  </>
}
