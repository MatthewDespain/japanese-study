import { useState } from 'react'
import NotesEditor from '../../../../shared/library/notes/NotesEditor'
import ModalDialog from '../../../../shared/components/ModalDialog'
import EntryDiscardDialog from '../../../../shared/library/components/EntryDiscardDialog'
import { useEntryDiscard } from '../../../../shared/library/useEntryDiscard'
import FolderAssignmentPanel from '../../../../shared/folders/components/FolderAssignmentPanel'
import { selectStructuredEntryFolder } from '../../../../shared/folders/structuredEntryFolderSelection'
import { allowsExplicitMembership } from '../../../../shared/folders/repository/sharedFolderDomain'
import { JLPT_LEVELS } from '../../../../shared/data/jlptLevels'
import type { FolderNode } from '../../../../shared/folders/types'
import type { KanjiEntry, KanjiInput } from '../../types/kanji'
import { validateKanjiInput } from '../../domain/kanjiValidation'

export default function KanjiEntryDialog({entry,entries,nodes,initialFolders,pending,blocked,onSave,onClose}:{
  entry?:KanjiEntry;entries:readonly KanjiEntry[];nodes:FolderNode[];initialFolders:readonly string[];
  pending:boolean;blocked:boolean;onSave:(input:KanjiInput,folders:readonly string[])=>Promise<void>;onClose:()=>void
}) {
  const [draft,setDraft]=useState(()=>({character:entry?.character??'',meaning:entry?.meaning??'',onyomi:entry?.onyomi.join(' / ')??'',kunyomi:entry?.kunyomi.join(' / ')??'',jlpt:entry?.jlpt,notes:entry?.notes??''}))
  const [folders,setFolders]=useState(()=>initialFolders.filter(id=>allowsExplicitMembership('kanji',nodes.find(n=>n.id===id))))
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const locked=pending||blocked||saving
  const discard = useEntryDiscard(draft, folders, onClose, () => pending || saving)
  const close = discard.requestClose
  async function save(){
    if(locked)return
    const result=validateKanjiInput(draft,entries,entry?.id)
    if(!result.ok){setError(result.issues.map(i=>i.message).join('\n'));return}
    setError('');setSaving(true)
    try{await onSave(result.value,folders)}
    catch(e){setError(e instanceof Error?e.message:String(e));setSaving(false)}
  }
  return <><ModalDialog title={entry?'Edit kanji':'Add kanji'} onClose={close} dismissOnEscape={!pending&&!saving}
    entryForm={{onSubmit:()=>void save(),footerNote:entry?'Existing flashcard progress and review history will be preserved.':'Two flashcards will be generated automatically.'}}
    actions={<><button type="button" className="secondary-button" onClick={close} disabled={pending||saving}>Cancel</button><button type="submit" className="primary-button" disabled={locked}>{saving?'Saving…':entry?'Save changes':'Add kanji'}</button></>}>
    {error&&<div className="error-notice vocab-form-error kanji-form-error" role="alert">{error}</div>}
    <div className="vocab-form-grid kanji-form">
      <fieldset className="vocab-entry-details" disabled={locked}>
        <div className="vocab-entry-heading"><div className="vocabulary-assignment-header"><span className="vocabulary-assignment-title" role="heading" aria-level={3}>Kanji details</span></div><small className="folder-dialog-hint">Enter the kanji and English meaning.</small></div>
        <div className="vocab-entry-fields">
          <label className="form-field"><span>Kanji *</span><input type="text" lang="ja" placeholder="父" value={draft.character} onChange={e=>setDraft({...draft,character:e.target.value})}/></label>
          <label className="form-field"><span>English meaning *</span><input type="text" placeholder="Father" value={draft.meaning} onChange={e=>setDraft({...draft,meaning:e.target.value})}/></label>
          <label className="form-field kanji-form-divider"><span>On'yomi (Chinese reading)</span><input type="text" lang="ja" placeholder="フ" value={draft.onyomi} onChange={e=>setDraft({...draft,onyomi:e.target.value})}/></label>
          <label className="form-field"><span>Kun'yomi (Japanese reading)</span><input type="text" lang="ja" placeholder="ちち / とう" value={draft.kunyomi} onChange={e=>setDraft({...draft,kunyomi:e.target.value})}/></label>
          <NotesEditor value={draft.notes} onChange={notes=>setDraft(old=>({...old,notes}))} />
          <div className="form-field kanji-jlpt-field kanji-form-divider"><span id="kanji-jlpt-label">JLPT level</span>
            <div className="pos-picker-inline kanji-jlpt-options" role="group" aria-labelledby="kanji-jlpt-label">
              {JLPT_LEVELS.map(level=><label className="pos-picker-option" key={level}><input type="checkbox" name="kanji-jlpt" value={level} checked={draft.jlpt===level} onChange={e=>setDraft({...draft,jlpt:e.target.checked?level:undefined})}/><span className={'grammar-jlpt '+level.toLowerCase()}>{level}</span></label>)}
            </div>
          </div>
        </div>
      </fieldset>
      <fieldset className="vocab-folder-assignment-field" disabled={locked}>
        <FolderAssignmentPanel nodes={nodes} selectedIds={folders} moduleName="kanji"
          getSelectionKind={n=>n.type==='lesson'?'single':n.type==='custom'?'multiple':null}
          handleSelect={id=>setFolders(old=>selectStructuredEntryFolder('kanji',nodes,old,id))}
          removeAssignment={id=>setFolders(old=>old.filter(x=>x!==id))}/>
      </fieldset>
    </div>
  </ModalDialog>
  {discard.open && <EntryDiscardDialog editing={Boolean(entry)} onKeepEditing={discard.keepEditing} onDiscard={discard.discard}/>}
  </>
}
