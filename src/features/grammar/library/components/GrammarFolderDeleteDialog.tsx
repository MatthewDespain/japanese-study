import { useState } from 'react'
import ModalDialog from '../../../../shared/components/ModalDialog'
import type { FolderDeletionPreview } from '../../storage/grammarFolderManagement'

export default function GrammarFolderDeleteDialog({names,prepare,commit,onClose,blocked}:{
  names:readonly string[];prepare:()=>Promise<FolderDeletionPreview>;commit:(preview:FolderDeletionPreview)=>Promise<void>;onClose:()=>void;blocked:boolean
}) {
  const [preview,setPreview]=useState<FolderDeletionPreview|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function next(){
    if(busy||blocked)return
    setBusy(true);setError('')
    try{if(preview){await commit(preview);onClose()}else setPreview(await prepare())}
    catch(e){setError(String(e));setPreview(null)}finally{setBusy(false)}
  }
  return <ModalDialog title="Delete shared folders" role="alertdialog" onClose={()=>{if(!busy)onClose()}} dismissOnEscape={!busy}
    actions={<><button className="secondary-button" disabled={busy} onClick={onClose}>Cancel</button><button className={preview?'primary-button app-modal-discard':'primary-button'} disabled={busy||blocked} onClick={next}>{preview?'Delete permanently':'Review impact'}</button></>}>
    <p>These folders are shared by Vocabulary, Grammar and Kanji. Deletion removes folder assignments and subfolders, not entries, flashcards or review history.</p>
    <ul>{names.map((name,i)=><li key={i}>{name}</li>)}</ul>
    {preview&&<><p><strong>{preview.folderIds.length} folders to delete</strong></p><p>Entries with affected assignments:</p><ul><li>Vocabulary: {preview.affectedEntries.vocabulary}</li><li>Grammar: {preview.affectedEntries.grammar}</li><li>Kanji: {preview.affectedEntries.kanji}</li></ul><p>Entries without remaining assignments appear in Custom Content (or retain their academic location).</p></>}
    {error&&<p role="alert" className="error-notice">{error}</p>}
  </ModalDialog>
}
