import { useEffect, useMemo, useRef, useState } from 'react'
import BulkDeleteDialog from '../../../../shared/library/components/BulkDeleteDialog'
import InlineFuriganaText from '../../../../shared/japanese/InlineFuriganaText'
import { getInlineFuriganaPlainText } from '../../../../shared/japanese/inlineFurigana'
import type { GrammarSnapshot, useGrammarLibrary } from '../hooks/useGrammarLibrary'

type Controller=ReturnType<typeof useGrammarLibrary>
type Plan=Awaited<ReturnType<Controller['previewEntryDeletion']>>
interface Props {
  snapshot:GrammarSnapshot
  selectedIds:readonly string[]
  hidden:number
  stale:boolean
  blocked:boolean
  preview:Controller['previewEntryDeletion']
  commit:Controller['commitEntryDeletion']
  onClose:()=>void
  onDeleted:()=>void
}
export default function GrammarBulkDeleteDialog({snapshot,selectedIds,hidden,stale,blocked,preview,commit,onClose,onDeleted}:Props) {
  const [plan,setPlan]=useState<Plan|null>(null)
  const [previewError,setPreviewError]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const submitting=useRef(false)
  useEffect(()=>{
    if(blocked)return
    let active=true
    preview(snapshot,selectedIds).then(result=>{if(active)setPlan(result)},cause=>{if(active)setPreviewError(cause instanceof Error?cause.message:String(cause))})
    return ()=>{active=false}
  },[snapshot,selectedIds,preview,blocked])
  const items=useMemo(()=>{
    const ids=new Set(selectedIds)
    return snapshot.entries.filter(e=>ids.has(e.id)).sort((a,b)=>getInlineFuriganaPlainText(a.grammar).localeCompare(getInlineFuriganaPlainText(b.grammar),'ja')||a.meaning.localeCompare(b.meaning))
      .map(e=>({id:e.id,primary:<InlineFuriganaText text={e.grammar}/>,secondary:<InlineFuriganaText text={e.meaning}/>}))
  },[snapshot,selectedIds])
  const mutations=plan?.participants.find(p=>p.feature==='grammar')?.mutations
  const summary=useMemo(()=>{
    if(!mutations)return undefined
    const result={entries:0,flashcards:0,memberships:0,reviewRecords:0}
    for(const m of mutations)if(m.kind==='delete'){
      if(m.store==='entries')result.entries++
      if(m.store==='cards')result.flashcards++
      if(m.store==='folderMemberships')result.memberships++
      if(m.store==='reviewHistory')result.reviewRecords++
    }
    return result
  },[mutations])
  const canDelete=Boolean(plan&&summary?.entries&&!stale&&!blocked&&!previewError)
  async function confirm(){
    if(!canDelete||!plan||submitting.current)return
    submitting.current=true;setBusy(true);setError('')
    try{await commit(plan);onDeleted()}
    catch(cause){setError(cause instanceof Error?cause.message:String(cause));submitting.current=false;setBusy(false)}
  }
  return <BulkDeleteDialog contentName="grammar" countLabel="Grammar entries" singular="entry" plural="entries"
    summary={summary} items={items} hidden={hidden} stale={stale} blocked={blocked} loading={!plan&&!previewError&&!blocked}
    previewError={previewError} error={error} busy={busy} canDelete={canDelete} onConfirm={confirm}
    onClose={()=>{if(!submitting.current)onClose()}}/>
}
