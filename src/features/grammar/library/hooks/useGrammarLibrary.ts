import { useCallback, useEffect, useRef, useState } from 'react'
import { openGrammarRepository } from '../../storage/openGrammarRepository'
import type { MultiScopeRepositoryReceipt } from '../../../../shared/storage/repository/contracts'
import { RepositoryError } from '../../../../shared/storage/repository/contracts'
import type { FolderDeletionPreview } from '../../storage/grammarFolderManagement'
import type { ReviewRating } from '../../../../shared/study/scheduling'
import type { GrammarReviewPreview } from '../../study/review/grammarReview'
import type { GrammarRatingReceipt, GrammarUndoToken } from '../../storage/grammarReviewRepository'
import type { GrammarCreateInput, GrammarRevision } from '../../storage/grammarRepository'

type Connection = Awaited<ReturnType<typeof openGrammarRepository>>
export type GrammarSnapshot = Connection['snapshot']
type Service = Connection['service']
type Plan = Awaited<ReturnType<Service['prepareCreate']>>
type State = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; snapshot: GrammarSnapshot }
let uncertain = false

/** Only publish a verified fresh snapshot. Never persist optimistic UI state.
 * An ambiguous commit retries the exact original plan once; a second
 * ambiguous outcome permanently blocks mutations until a full reload. */
export function useGrammarLibrary(open = openGrammarRepository) {
  const connection = useRef<Connection | null>(null)
  const busy = useRef(false)
  const [state, setState] = useState<State>({kind:'loading'})
  const [pending, setPending] = useState(false)
  const [blocked, setBlocked] = useState(() => uncertain)
  useEffect(() => {
    let active = true
    let opened: Connection | undefined
    open().then(value => {
      if (!active) { value.close(); return }
      opened = value
      connection.current = value
      setState({kind:'ready', snapshot:value.snapshot})
    }, error => { if(active) setState({kind:'error', message: String(error)}) })
    return () => {
      active = false
      connection.current = null
      if (!busy.current) opened?.close()
    }
  }, [open])
  async function execute<P,R>(prepare: (connection: Connection, id: string) => Promise<P | null>, commit: (connection:Connection, plan:P)=>Promise<R>, verify?:(receipt:R,snapshot:GrammarSnapshot)=>void, refresh?:(connection:Connection,base:GrammarSnapshot,plan:P,receipt:R)=>Promise<GrammarSnapshot>) {
    const current = connection.current
    const base = state.kind==='ready'?state.snapshot:undefined
    if (!current || !base || busy.current || uncertain || blocked) throw new Error('Storage is busy or requires reload.')
    busy.current = true
    setPending(true)
    let committed = false
    let result: R | undefined
    try {
      const plan = await prepare(current, crypto.randomUUID())
      if (plan) {
        try { result = await commit(current,plan) }
        catch (error) {
          if (!(error instanceof RepositoryError) || error.code !== 'unknown-outcome') throw error
          try { result = await commit(current,plan) }
          catch {
            uncertain = true
            setBlocked(true)
            throw new Error('Save outcome could not be verified. Reload and inspect the library before retrying.')
          }
        }
        committed = true
      }
      const snapshot = plan && refresh ? await refresh(current,base,plan,result as R) : await current.service.read()
      if (plan && verify) verify(result as R,snapshot)
      if (connection.current === current) setState({kind:'ready',snapshot})
    } catch(error) {
      if (committed) {
        uncertain = true
        setBlocked(true)
        throw new Error('The save committed but the library could not be refreshed. Reload before making changes.',{cause:error})
      }
      // Known conflicts never silently rebase user edits. Keep original
      // form/selection and require a reload before repeating that intent.
      if (error instanceof RepositoryError && error.code === 'conflict') {
        setBlocked(true)
        throw new Error('Grammar or shared folders changed in another session. Reload and review your changes before retrying.',{cause:error})
      }
      throw error
    } finally {
      busy.current = false
      if (connection.current === current) setPending(false)
      else current.close()
    }
  }
  function run(prepare: (service:Service,id:string)=>Promise<Plan|null>) {
    return execute((c,id)=>prepare(c.service,id),(c,plan)=>c.service.commit(plan))
  }
  function folderCommand(prepare:(c:Connection,id:string)=>ReturnType<Connection['folderManagement']['create']>) {
    return execute(prepare,(c,plan)=>c.folderManagement.commit(plan))
  }
  function verifyReviewReceipt(receipt:MultiScopeRepositoryReceipt,snapshot:GrammarSnapshot) {
    if(receipt.revisions.find(r=>r.feature==='grammar')?.revision!==snapshot.grammarRevision||
      receipt.revisions.find(r=>r.feature==='folders')?.revision!==snapshot.folderRevision)
      throw new Error('Review receipt no longer matches the current library.')
  }
  function verifyRating(receipt:GrammarRatingReceipt,snapshot:GrammarSnapshot) {
    verifyReviewReceipt(receipt.receipt,snapshot)
    if(snapshot.grammarRevision!==receipt.undo.grammarRevision||snapshot.folderRevision!==receipt.undo.folderRevision)
      throw new Error('Review receipt no longer matches the current library.')
  }
  const readReviewDay=useCallback(async (revision:GrammarRevision,now:number) => {
    const current=connection.current
    if(!current||uncertain||blocked)throw new Error('Reload before reviewing.')
    return current.reviewService.readReviewDay(revision,now)
  },[blocked])
  const previewEntryDeletion=useCallback(async (revision:GrammarRevision,ids:readonly string[])=>{
    const current=connection.current
    if(!current||busy.current||uncertain||blocked)throw new Error('Storage is busy or requires reload.')
    return current.service.prepareDelete(crypto.randomUUID(),revision,ids)
  },[blocked])
  return {
    previewEntryDeletion,
    commitEntryDeletion:(plan:NonNullable<Plan>)=>run(async()=>plan),
    state, pending, blocked, readReviewDay,
    async rateReview(revision:GrammarRevision,preview:GrammarReviewPreview,rating:ReviewRating,now:number) {
      let token:GrammarUndoToken|undefined
      await execute((c,id)=>c.reviewService.prepareRating(id,revision,preview,rating,now),
        (c,plan)=>c.reviewService.commitRating(plan),(receipt,snapshot)=>{
          verifyRating(receipt,snapshot)
          token=receipt.undo
        },(c,base,plan,receipt)=>c.reviewService.refreshSnapshot(base,plan.request,receipt.receipt))
      if(!token)throw new Error('Review was not confirmed.')
      return token
    },
    undoReview:(token:GrammarUndoToken)=>execute((c,id)=>c.reviewService.prepareUndo(id,token),(c,plan)=>c.reviewService.commitUndo(plan),verifyReviewReceipt,
      (c,base,plan,receipt)=>c.reviewService.refreshSnapshot(base,plan,receipt)),
    setReviewMetadata:(revision:GrammarRevision,cardId:string,field:'flagged'|'suspended',value:boolean)=>
      execute((c,id)=>c.reviewService.prepareMetadata(id,revision,cardId,field,value),(c,plan)=>c.reviewService.commitMetadata(plan),verifyReviewReceipt,
        (c,base,plan,receipt)=>c.reviewService.refreshSnapshot(base,plan,receipt)),
    resetReviewProgress:(revision:GrammarRevision,cardId:string)=>
      execute((c,id)=>c.reviewService.prepareReset(id,revision,cardId,Date.now()),(c,plan)=>c.reviewService.commitMetadata(plan),verifyReviewReceipt,
        (c,base,plan,receipt)=>c.reviewService.refreshSnapshot(base,plan,receipt)),
    organize:(revision:GrammarRevision,updates:readonly {entryId:string;folderIds:readonly string[]}[])=>run((s,id)=>s.prepareMemberships(id,revision,updates)),
    createFolder:(revision:string,name:string,parent:string)=>folderCommand((c,id)=>c.folderManagement.create(id,revision,crypto.randomUUID(),name,parent,Date.now())),
    renameFolder:(revision:string,id:string,name:string)=>folderCommand((c,op)=>c.folderManagement.rename(op,revision,id,name,Date.now())),
    moveFolders:(revision:string,ids:readonly string[],target:string)=>folderCommand((c,op)=>c.folderManagement.move(op,revision,ids,target,Date.now())),
    async previewFolderDeletion(revision:string,ids:readonly string[]) {
      const current=connection.current
      if(!current||busy.current||uncertain||blocked)throw new Error('Storage is busy or requires reload.')
      return current.folderManagement.previewDelete(crypto.randomUUID(),revision,ids)
    },
    deleteFolders:(preview:FolderDeletionPreview)=>folderCommand(async()=>preview.request),

    createBatch: (revision: GrammarRevision, rows: readonly GrammarCreateInput[]) => run((s,id) => s.prepareCreate(id,revision,rows,Date.now())),
    create: (revision: GrammarRevision, row: GrammarCreateInput) => run((s,id) => s.prepareCreate(id,revision,[row],Date.now())),
    edit: (revision: GrammarRevision, row: GrammarCreateInput) => run((s,id) => s.prepareEdit(id,revision,row,Date.now())),
    remove: (revision: GrammarRevision, ids: readonly string[]) => run((s,id) => s.prepareDelete(id,revision,ids)),
    async exportLibrary() {
      const current = connection.current
      if (!current || busy.current || uncertain || blocked) throw new Error('Reload before exporting.')
      const data = await current.service.read()
      // Explicit library export, not a full collection or review history backup.
      const json = JSON.stringify({format:'japanese-study-grammar-library',version:1,exportedAt:Date.now(),
        entries:data.entries,cards:data.cards,memberships:data.memberships,folders:data.nodes,settings:data.settings ?? null},null,2)
      const url = URL.createObjectURL(new Blob([json],{type:'application/json'}))
      const a = document.createElement('a')
      a.href = url; a.download = 'japanese-study-grammar-library.json'; a.click()
      setTimeout(() => URL.revokeObjectURL(url),1000)
    }
  }
}
