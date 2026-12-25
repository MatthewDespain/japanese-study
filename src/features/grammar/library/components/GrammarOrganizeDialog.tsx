import { useState } from 'react'
import ModalDialog from '../../../../shared/components/ModalDialog'
import FolderPicker from '../../../../shared/folders/components/FolderPicker'
import { allowsExplicitMembership } from '../../../../shared/folders/repository/sharedFolderDomain'
import type { FolderNode } from '../../../../shared/folders/types'

export default function GrammarOrganizeDialog({count,nodes,initial,initialMode='add',onSave,onClose,blocked}:{
  count:number;nodes:FolderNode[];initial:readonly string[];initialMode?:'add'|'replace';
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
  return <ModalDialog title={'Organize '+count+' grammar '+(count===1?'point':'points')} onClose={()=>{if(!busy)onClose()}} dismissOnEscape={!busy}
    actions={<><button className="secondary-button" disabled={busy} onClick={onClose}>Cancel</button><button className="primary-button" disabled={busy||blocked||(mode==='add'&&!ids.length)} onClick={save}>Apply</button></>}>
    <fieldset disabled={busy||blocked} className="grammar-form">
      <label><input type="radio" checked={mode==='add'} onChange={()=>setMode('add')}/> Add to selected folders (keep existing assignments)</label>
      <label><input type="radio" checked={mode==='replace'} onChange={()=>setMode('replace')}/> Replace existing assignments</label>
      <FolderPicker nodes={nodes} assignment={{selectedIds:ids,getSelectionKind:n=>allowsExplicitMembership('grammar',n)?'multiple':null}} onSelect={id=>setIds(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])} label="Destination folders"/>
      {mode==='replace'&&!ids.length&&<p>All selected entries will be unassigned and appear in Custom Content.</p>}
    </fieldset>
    {error&&<p role="alert" className="error-notice">{error}</p>}
  </ModalDialog>
}
