import { useEffect, useRef, useState } from 'react'
import { openGrammarRepository } from '../../storage/openGrammarRepository'
import { RepositoryError } from '../../../../shared/storage/repository/contracts'
import type { FolderDeletionPreview } from '../../storage/grammarFolderManagement'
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
export function useGrammarLibrary() {
  const connection = useRef<Connection | null>(null)
  const busy = useRef(false)
  const [state, setState] = useState<State>({kind:'loading'})
  const [pending, setPending] = useState(false)
  const [blocked, setBlocked] = useState(() => uncertain)
  useEffect(() => {
    let active = true
    let opened: Connection | undefined
    openGrammarRepository().then(value => {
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
  }, [])
  async function execute<P>(prepare: (connection: Connection, id: string) => Promise<P | null>, commit: (connection:Connection, plan:P)=>Promise<unknown>) {
    const current = connection.current
    if (!current || busy.current || uncertain || blocked) throw new Error('Storage is busy or requires reload.')
    busy.current = true
    setPending(true)
    let committed = false
    try {
      const plan = await prepare(current, crypto.randomUUID())
      if (plan) {
        try { await commit(current,plan) }
        catch (error) {
          if (!(error instanceof RepositoryError) || error.code !== 'unknown-outcome') throw error
          try { await commit(current,plan) }
          catch {
            uncertain = true
            setBlocked(true)
            throw new Error('Save outcome could not be verified. Reload and inspect the library before retrying.')
          }
        }
        committed = true
      }
      const snapshot = await current.service.read()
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
  return {
    state, pending, blocked,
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
