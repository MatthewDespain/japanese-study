import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import BulkDeleteDialog from './BulkDeleteDialog'

import { summarizeEntryDeletion } from '../entryDeletionSummary'
import type { DeletionPlan } from '../entryDeletionSummary'

export default function PreparedEntryDeleteDialog<P extends DeletionPlan>({feature,countLabel,items,hidden,stale,blocked,preview,commit,onClose,onDeleted}:{
  feature:'grammar'|'kanji';countLabel:string;items:readonly {id:string;primary:ReactNode;secondary:ReactNode}[];hidden:number;stale:boolean;blocked:boolean;
  preview:()=>Promise<P>;commit:(plan:P)=>Promise<void>;onClose:()=>void;onDeleted:()=>void
}) {
  const [prepareInitial]=useState(()=>preview)
  const [plan,setPlan]=useState<P|null>(null)
  const [previewError,setPreviewError]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const submitting=useRef(false)
  useEffect(()=>{
    if(blocked)return
    let active=true
    void prepareInitial().then(result=>{if(active)setPlan(result)},cause=>{if(active)setPreviewError(cause instanceof Error?cause.message:String(cause))})
    return ()=>{active=false}
  },[prepareInitial,blocked])
  const summary=useMemo(()=>plan?summarizeEntryDeletion(plan,feature):undefined,[plan,feature])
  const canDelete=Boolean(plan&&summary?.entries&&!stale&&!blocked&&!previewError)
  async function confirm(){
    if(!canDelete||!plan||submitting.current)return
    submitting.current=true;setBusy(true);setError('')
    try{await commit(plan);onDeleted()}
    catch(cause){setError(cause instanceof Error?cause.message:String(cause));submitting.current=false;setBusy(false)}
  }
  return <BulkDeleteDialog contentName={feature} countLabel={countLabel} singular="entry" plural="entries" summary={summary} items={items} hidden={hidden}
    stale={stale} blocked={blocked} loading={!plan&&!previewError&&!blocked} previewError={previewError} error={error} busy={busy}
    canDelete={canDelete} onConfirm={confirm} onClose={()=>{if(!submitting.current)onClose()}}/>
}
