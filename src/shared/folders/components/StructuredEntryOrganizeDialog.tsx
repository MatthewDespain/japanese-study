import { useState } from 'react'
import ModalDialog from '../../components/ModalDialog'
import FolderPicker from './FolderPicker'
import { selectStructuredEntryFolder } from '../structuredEntryFolderSelection'
import type { FolderNode } from '../types'

export default function StructuredEntryOrganizeDialog({module,count,nodes,initial,initialMode='add',onSave,onClose,blocked}:{
  module:'grammar'|'kanji';count:number;nodes:FolderNode[];initial:readonly string[];initialMode?:'add'|'replace';
  onSave:(ids:readonly string[],mode:'add'|'replace')=>Promise<void>;onClose:()=>void;blocked:boolean
}) {
  const [ids,setIds]=useState([...initial])
  const [mode,setMode]=useState(initialMode)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function save(){
    if(busy||blocked)return
    setBusy(true);setError('')
    try{await onSave(ids,mode);onClose()}catch(e){setError(String(e))}finally{setBusy(false)}
  }
  return <ModalDialog title={'Organize '+count+(module==='grammar'?' grammar '+(count===1?'point':'points'):' kanji')} onClose={()=>{if(!busy)onClose()}} dismissOnEscape={!busy}
    actions={<><button className="secondary-button" disabled={busy} onClick={onClose}>Cancel</button><button className="primary-button" disabled={busy||blocked||(mode==='add'&&!ids.length)} onClick={save}>Apply</button></>}>
    <fieldset disabled={busy||blocked} className="grammar-form structured-entry-organize-form">
      <label><input type="radio" checked={mode==='add'} onChange={()=>setMode('add')}/> Add to selected folders (replace the academic lesson if selected)</label>
      <label><input type="radio" checked={mode==='replace'} onChange={()=>setMode('replace')}/> Replace existing assignments</label>
      <FolderPicker nodes={nodes} assignment={{selectedIds:ids,getSelectionKind:n=>n.type==='lesson'?'single':n.type==='custom'?'multiple':null}} onSelect={id=>setIds(old=>selectStructuredEntryFolder(module,nodes,old,id))} label="Destination folders"/>
      {mode==='replace'&&!ids.length&&<p>All selected entries will be unassigned and appear in Custom Content.</p>}
    </fieldset>
    {error&&<p role="alert" className="error-notice">{error}</p>}
  </ModalDialog>
}
