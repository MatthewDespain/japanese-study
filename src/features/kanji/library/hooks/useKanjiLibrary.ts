import { useCallback, useEffect, useRef, useState } from 'react'
import { RepositoryError } from '../../../../shared/storage/repository/contracts'
import type { KanjiStorageConnection } from '../../storage/openKanjiRepository'
import type { KanjiUndoToken } from '../../storage/kanjiReviewRepository'
import type { KanjiReviewPreview } from '../../study/review/kanjiReview'
import type { ReviewRating } from '../../../../shared/study/scheduling'
import type { MultiScopeRepositoryReceipt } from '../../../../shared/storage/repository/contracts'
import type { KanjiCreateInput, KanjiRevision } from '../../storage/kanjiRepository'

export type KanjiSnapshot = KanjiStorageConnection['snapshot']
type Service=KanjiStorageConnection['service']
type Plan=Awaited<ReturnType<Service['prepareCreate']>>
type FolderPlan=NonNullable<Awaited<ReturnType<KanjiStorageConnection['folderManagement']['create']>>>
type FolderPreview=Awaited<ReturnType<KanjiStorageConnection['folderManagement']['previewDelete']>>
type State = {kind:'loading'} | {kind:'error';message:string} | {kind:'ready';snapshot:KanjiSnapshot}
let uncertain = false

/** Confirm exact plans once, replay identical unknown outcomes, fail closed. */
export function useKanjiLibrary(open:()=>Promise<KanjiStorageConnection>) {
  const connection=useRef<KanjiStorageConnection|null>(null)
  const busy=useRef<KanjiStorageConnection|null>(null)
  const [state,setState]=useState<State>({kind:'loading'})
  const [pending,setPending]=useState(false)
  const [blocked,setBlocked]=useState(()=>uncertain)
  useEffect(()=>{
    let active=true
    let opened:KanjiStorageConnection|undefined
    void open().then(value=>{
      if(!active){value.close();return}
      opened=value;connection.current=value
      setState({kind:'ready',snapshot:value.snapshot})
    },error=>{if(active)setState({kind:'error',message:String(error)})})
    return ()=>{
      active=false;connection.current=null
      if(opened && busy.current!==opened)opened.close()
    }
  },[open])
  async function execute<P,R>(prepare:(c:KanjiStorageConnection,id:string)=>Promise<P|null>,commit:(c:KanjiStorageConnection,plan:P)=>Promise<R>,
    refresh?:(c:KanjiStorageConnection,base:KanjiSnapshot,plan:P,receipt:R)=>Promise<KanjiSnapshot>,
    confirm?:(receipt:R,snapshot:KanjiSnapshot)=>void) {
    const current=connection.current,base=state.kind==='ready'?state.snapshot:undefined
    if(!current||!base||busy.current||blocked||uncertain)throw new Error('Storage is busy or requires reload.')
    busy.current=current;setPending(true)
    let committed=false
    try {
      const plan=await prepare(current,crypto.randomUUID())
      let snapshot:KanjiSnapshot
      if(plan) {
        let receipt:R
        try {receipt=await commit(current,plan)}
        catch(error) {
          if(!(error instanceof RepositoryError)||error.code!=='unknown-outcome')throw error
          try {receipt=await commit(current,plan)}
          catch {uncertain=true;setBlocked(true);throw new Error('Save outcome could not be verified. Reload and inspect the library before retrying.')}
        }
        committed=true
        snapshot=refresh?await refresh(current,base,plan,receipt):await current.service.read()
        confirm?.(receipt,snapshot)
      } else snapshot=base
      if(connection.current===current)setState({kind:'ready',snapshot})
    } catch(error) {
      if(committed) {
        uncertain=true;setBlocked(true)
        throw new Error('The save committed but the library could not be refreshed. Reload before making changes.',{cause:error})
      }
      if(error instanceof RepositoryError&&error.code==='conflict'){
        setBlocked(true)
        throw new Error('Kanji or shared folders changed in another session. Reload and review your changes before retrying.',{cause:error})
      }
      throw error
    } finally {
      busy.current=null
      if(connection.current===current)setPending(false)
      else current.close()
    }
  }
  function run(prepare:(s:Service,id:string)=>Promise<Plan|null>,cardOnly=false) {
    return execute((c,id)=>prepare(c.service,id),(c,p)=>c.service.commit(p),cardOnly?(c,base,p,r)=>c.service.refreshCardSnapshot(base,p,r):undefined)
  }
  function folderCommand(prepare:(c:KanjiStorageConnection,id:string)=>Promise<FolderPlan|null>) {
    return execute(prepare,(c,p)=>c.folderManagement.commit(p))
  }
  const previewEntryDeletion=useCallback(async(revision:KanjiRevision,ids:readonly string[])=>{
    const current=connection.current
    if(!current||busy.current||blocked||uncertain)throw new Error('Storage is busy or requires reload.')
    return current.service.prepareDelete(crypto.randomUUID(),revision,ids)
  },[blocked])
  const previewFolderDeletion=useCallback(async(revision:string,ids:readonly string[])=>{
    const current=connection.current
    if(!current||busy.current||blocked||uncertain)throw new Error('Storage is busy or requires reload.')
    return current.folderManagement.previewDelete(crypto.randomUUID(),revision,ids)
  },[blocked])
  function verifyReviewReceipt(receipt:MultiScopeRepositoryReceipt,snapshot:KanjiSnapshot) {
    if(receipt.revisions.find(r=>r.feature==='kanji')?.revision!==snapshot.kanjiRevision||
      receipt.revisions.find(r=>r.feature==='folders')?.revision!==snapshot.folderRevision)
      throw new Error('Review receipt no longer matches the current library.')
  }
  const readReviewDay=useCallback(async(revision:KanjiRevision,now:number)=>{
    const current=connection.current
    if(!current||uncertain||blocked)throw new Error('Reload before reviewing.')
    return current.reviewService.readReviewDay(revision,now)
  },[blocked])
  return {state,pending,blocked,readReviewDay,
    async rateReview(revision:KanjiRevision,preview:KanjiReviewPreview,rating:ReviewRating,now:number) {
      let token:KanjiUndoToken|undefined
      await execute((c,id)=>c.reviewService.prepareRating(id,revision,preview,rating,now),
        (c,p)=>c.reviewService.commitRating(p),(c,base,p,r)=>c.reviewService.refreshSnapshot(base,p.request,r.receipt),
        (r,snapshot)=>{
          verifyReviewReceipt(r.receipt,snapshot)
          if(snapshot.kanjiRevision!==r.undo.kanjiRevision||snapshot.folderRevision!==r.undo.folderRevision)
            throw new Error('Undo token no longer matches the current library.')
          token=r.undo
        })
      if(!token)throw new Error('Review was not confirmed.')
      return token
    },
    undoReview:(token:KanjiUndoToken)=>execute((c,id)=>c.reviewService.prepareUndo(id,token),
      (c,p)=>c.reviewService.commitUndo(p),(c,base,p,r)=>c.reviewService.refreshSnapshot(base,p,r),verifyReviewReceipt),
    create:(revision:KanjiRevision,row:KanjiCreateInput)=>run((s,id)=>s.prepareCreate(id,revision,[row],Date.now())),
    createBatch:(revision:KanjiRevision,rows:readonly KanjiCreateInput[])=>run((s,id)=>s.prepareCreate(id,revision,rows,Date.now())),
    edit:(revision:KanjiRevision,row:KanjiCreateInput)=>run((s,id)=>s.prepareEdit(id,revision,row,Date.now())),
    organize:(revision:KanjiRevision,updates:readonly {entryId:string;folderIds:readonly string[]}[])=>run((s,id)=>s.prepareMemberships(id,revision,updates)),
    previewEntryDeletion,commitEntryDeletion:(plan:Plan)=>run(async()=>plan),
    createFolder:(revision:string,name:string,parent:string)=>folderCommand((c,id)=>c.folderManagement.create(id,revision,crypto.randomUUID(),name,parent,Date.now())),
    renameFolder:(revision:string,id:string,name:string)=>folderCommand((c,op)=>c.folderManagement.rename(op,revision,id,name,Date.now())),
    moveFolders:(revision:string,ids:readonly string[],target:string)=>folderCommand((c,op)=>c.folderManagement.move(op,revision,ids,target,Date.now())),
    previewFolderDeletion,deleteFolders:(preview:FolderPreview)=>folderCommand(async()=>preview.request),
    setReviewMetadata:(revision:KanjiRevision,cardId:string,field:'flagged'|'suspended',value:boolean)=>run((s,id)=>s.prepareMetadata(id,revision,cardId,field,value),true),
    resetReviewProgress:(revision:KanjiRevision,cardId:string)=>run((s,id)=>s.prepareReset(id,revision,cardId,Date.now()),true)
  }
}
