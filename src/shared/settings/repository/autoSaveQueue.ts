import { RepositoryError } from '../../storage/repository/contracts'

export const SETTINGS_AUTOSAVE_DELAY_MS = 250
export type AutoSaveStatus = {kind:'pending'|'saving'|'saved'|'error'|'reload';message:string}

/** Coalesce rapid input and serialize verified writes. A new draft never
 * overwrites an in-flight write or uses that write's old revision. */
export function createAutoSaveQueue<T>(save:(value:T)=>Promise<unknown>,report:(status:AutoSaveStatus|null)=>void,delay=SETTINGS_AUTOSAVE_DELAY_MS){
  let pending:{value:T}|null=null
  let timer:ReturnType<typeof setTimeout>|undefined
  let running:Promise<void>|null=null
  let blocked=false
  let invalid=false
  const clearTimer=()=>{clearTimeout(timer);timer=undefined}
  function flush():Promise<void>{
    clearTimer()
    if(running)return running
    if(blocked||!pending)return Promise.resolve()
    running=(async()=>{
      while(pending&&!blocked){
        const job=pending
        pending=null
        report({kind:'saving',message:'Saving…'})
        try{await save(job.value)}
        catch(error){
          if(!invalid)pending??=job
          blocked=error instanceof RepositoryError&&['conflict','unknown-outcome'].includes(error.code)
          report({kind:blocked?'reload':'error',message:error instanceof Error?error.message:'Could not save settings.'})
          return
        }
      }
      report(invalid?null:{kind:'saved',message:'Changes saved automatically.'})
    })().finally(()=>{running=null})
    return running
  }
  return {
    submit(value:T){if(blocked)return;invalid=false;pending={value};report({kind:'pending',message:'Saving changes automatically…'});clearTimer();timer=setTimeout(()=>{void flush()},delay)},
    cancelPending(){invalid=true;clearTimer();pending=null;if(!running&&!blocked)report(null)},
    reset(){clearTimer();pending=null;blocked=false;invalid=false;report(null)},
    flush,
  }
}
