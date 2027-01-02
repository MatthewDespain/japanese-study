import { useEffect, useRef, useState } from 'react'
import { createAutoSaveQueue } from './autoSaveQueue'
import type { AutoSaveStatus } from './autoSaveQueue'

export function useAutoSaveDraft<T>(save:(value:T)=>Promise<unknown>){
  const [draft,setDraft]=useState<T|null>(null)
  const [feedback,setFeedback]=useState<AutoSaveStatus|null>(null)
  const saveRef=useRef(save)
  const queueRef=useRef<ReturnType<typeof createAutoSaveQueue<T>>|null>(null)
  useEffect(()=>{saveRef.current=save},[save])
  useEffect(()=>{
    const queue=createAutoSaveQueue<T>(value=>saveRef.current(value),setFeedback)
    queueRef.current=queue
    const flush=()=>{void queue.flush()}
    window.addEventListener('pagehide',flush)
    return()=>{window.removeEventListener('pagehide',flush);flush();queueRef.current=null}
  },[])
  function change(next:T,valid=true){
    setDraft(next)
    if(valid)queueRef.current?.submit(next)
    else queueRef.current?.cancelPending()
  }
  function reset(){queueRef.current?.reset();setDraft(null)}
  function flush(){return queueRef.current?.flush()}
  return {draft,feedback,blocked:feedback?.kind==='reload',change,reset,flush}
}
