import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Folder, FolderX, Trash2 } from 'lucide-react'
import ModalDialog from '../../components/ModalDialog'
import type { FolderModule } from '../repository/sharedFolderDomain'

export interface FolderDeletionImpact {
  folderIds: readonly string[]
  affectedEntries: Readonly<Record<FolderModule,number>>
}

export function SharedFolderDeleteDetails({names,preview,unavailable=false}:{names:readonly string[];preview:FolderDeletionImpact|null;unavailable?:boolean}) {
  return <div className="shared-folder-delete-details">
    <div className="bulk-delete-warning"><AlertTriangle size={22} aria-hidden="true"/><div>
      <strong>This action cannot be undone.</strong>
      <p>These folders are shared by Vocabulary, Grammar and Kanji. Deleting them removes their subfolders and folder assignments.</p>
    </div></div>
    <section>
      <h3>Selected folders <span className="shared-folder-delete-count">{names.length}</span></h3>
      <ul className="shared-folder-delete-list">{names.map((name,i)=><li key={i}><Folder size={17} aria-hidden="true"/><span>{name}</span></li>)}</ul>
    </section>
    <section aria-live="polite">
      <h3>Deletion impact</h3>
      <div className="shared-folder-delete-total"><FolderX size={23} aria-hidden="true"/><strong>{preview?.folderIds.length??'—'}</strong><span>Folders to delete, including subfolders</span></div>
      <h4>Entries with affected folder assignments</h4>
      <div className="shared-folder-delete-stats">
        {(['vocabulary','grammar','kanji'] as const).map(module=><div key={module} className={'shared-folder-impact-'+module}><strong>{preview?.affectedEntries[module]??'—'}</strong><span>{module==='vocabulary'?'Vocabulary':module==='grammar'?'Grammar':'Kanji'}</span></div>)}
      </div>
      <p className="shared-folder-delete-hint" style={{visibility:preview?'hidden':undefined}}>{unavailable?'Deletion impact unavailable.':'Calculating deletion impact…'}</p>
    </section>
    <div className="shared-folder-delete-preserved"><strong>Study materials are preserved.</strong><p>Entries, flashcards and review history will not be deleted. Entries without remaining assignments appear in Custom Content or retain their academic location.</p></div>
  </div>
}

export default function SharedFolderDeleteDialog<P extends FolderDeletionImpact>({names,prepare,commit,onClose,blocked}:{
  names:readonly string[];prepare:()=>Promise<P>;commit:(preview:P)=>Promise<void>;onClose:()=>void;blocked:boolean
}) {
  const [preview,setPreview]=useState<P|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  // Each mounted dialog captures the original selection and revision. Never
  // silently recalculate a different impact after the user has reviewed it.
  const [prepareInitial]=useState(()=>prepare)
  const submitting=useRef(false)
  useEffect(()=>{
    let active=true
    void prepareInitial().then(value=>{if(active)setPreview(value)},cause=>{
      if(active)setError(cause instanceof Error?cause.message:String(cause))
    })
    return ()=>{active=false}
  },[prepareInitial])
  async function confirm(){
    if(submitting.current||blocked||!preview)return
    submitting.current=true;setBusy(true);setError('')
    try{await commit(preview);onClose()}
    catch(e){setError(e instanceof Error?e.message:String(e));setPreview(null)}
    finally{submitting.current=false;setBusy(false)}
  }
  const close=()=>{if(!submitting.current)onClose()}
  return <ModalDialog title="Delete shared folders" className="shared-folder-delete-dialog" role="alertdialog" onClose={close} dismissOnEscape={!busy}
    actions={<><button type="button" className="secondary-button" disabled={busy} onClick={close} autoFocus>Cancel</button><button type="button" className="bulk-delete-confirm" disabled={busy||blocked||!preview} onClick={confirm}><Trash2 size={16} aria-hidden="true"/>{busy?'Deleting…':'Delete permanently'}</button></>}>
    <SharedFolderDeleteDetails names={names} preview={preview} unavailable={Boolean(error)||blocked}/>
    {error&&<p role="alert" className="error-notice">{error} Close this dialog and reopen it to review the current impact.</p>}
    {blocked&&<p role="alert" className="error-notice">Folder changes are blocked. Reload and review the current collection.</p>}
  </ModalDialog>
}
