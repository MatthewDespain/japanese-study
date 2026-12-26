import { useEffect,useId,useMemo,useRef,useState } from 'react'
import { ArrowLeft,ArrowRight,Check,CheckCircle2,Download,Folder,Layers,ListFilter,Plus,X } from 'lucide-react'
import ModalDialog from '../../../../shared/components/ModalDialog'
import ImportStepper from '../../../../shared/import/components/ImportStepper'
import ImportSourceStep from '../../../../shared/import/components/ImportSourceStep'
import ImportMappingStep from '../../../../shared/import/components/ImportMappingStep'
import ImportPreviewStep from '../../../../shared/import/components/ImportPreviewStep'
import { resolveImportNavigation } from '../../../../shared/import/navigation'
import type { ImportStep } from '../../../../shared/import/navigation'
import type { ImportParseOptions,ParsedImportDocument } from '../../../../shared/import/types'
import GrammarFolderAssignment from '../../library/components/GrammarFolderAssignment'
import { getFolderPath } from '../../../../shared/folders/tree'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import type { FolderNode } from '../../../../shared/folders/types'
import InlineFuriganaText from '../../../../shared/japanese/InlineFuriganaText'
import type { GrammarEntry,GrammarInput } from '../../types/grammar'
import type { GrammarCreateInput } from '../../storage/grammarRepository'
import { GRAMMAR_IMPORT_FIELDS,GRAMMAR_IMPORT_EXAMPLE,emptyGrammarMapping,parseGrammarImport,suggestGrammarMapping,validateGrammarMapping,validateGrammarImport,buildGrammarImportBatch } from '../grammarImport'
import type { ImportPreviewColumn } from '../../../../shared/import/components/ImportPreviewStep'

const columns:ImportPreviewColumn<GrammarInput,string>[]=[
  {key:'grammar',label:'Grammar',className:'import-japanese',render:r=><InlineFuriganaText text={r.input.grammar}/>},
  {key:'meaning',label:'Meaning',render:r=><InlineFuriganaText text={r.input.meaning}/>},
  {key:'formation',label:'Formation',render:r=>r.input.formations.map(f=><div key={f.id}><strong>{f.customCategory??f.category}: </strong><InlineFuriganaText text={f.rule}/></div>)},
  {key:'jlpt',label:'JLPT',render:r=>r.input.jlpt??'—'},
  {key:'optional',label:'Additional information',render:r=><>{r.input.explanation&&<div className="grammar-import-multiline"><InlineFuriganaText text={r.input.explanation}/></div>}{r.input.examples.map(e=><div key={e.id}><InlineFuriganaText text={e.japanese}/> {e.english&&<> — <InlineFuriganaText text={e.english}/></>}</div>)}</>}
]

export default function GrammarImportDialog({entries,nodes,initialFolders,blocked,onImport,onClose,onImportAnother}:{entries:readonly GrammarEntry[];nodes:FolderNode[];initialFolders:readonly string[];blocked:boolean;onImport:(rows:GrammarCreateInput[])=>Promise<void>;onClose:()=>void;onImportAnother?:()=>void}) {
  const [text,setText]=useState('')
  const [options,setOptions]=useState<ImportParseOptions>({delimiter:'auto',hasHeader:'auto'})
  const [document,setDocument]=useState<ParsedImportDocument|null>(null)
  const [mapping,setMapping]=useState(emptyGrammarMapping)
  const [step,setStep]=useState<ImportStep>(0)
  const [folderIds,setFolderIds]=useState(initialFolders.filter(id=>id!==CUSTOM_CONTENT_FOLDER_ID))
  const [loading,setLoading]=useState(false)
  const [busy,setBusy]=useState(false)
  const submitting=useRef(false)
  const [discard,setDiscard]=useState(false)
  const [error,setError]=useState('')
  const [completed,setCompleted]=useState<{imported:number;duplicates:number;invalid:number;destinations:string[]}|null>(null)
  const dialogRef=useRef<HTMLDialogElement>(null)
  const bodyRef=useRef<HTMLDivElement>(null)
  const titleId=useId()
  useEffect(()=>{
    const dialog=dialogRef.current
    const previouslyFocused=dialog?.ownerDocument.activeElement
    if(dialog&&!dialog.open)dialog.showModal()
    return ()=>{if(dialog?.open)dialog.close();if(previouslyFocused instanceof HTMLElement&&previouslyFocused.isConnected)previouslyFocused.focus()}
  },[])
  useEffect(()=>{if(bodyRef.current)bodyRef.current.scrollTop=0},[step,completed])

  const result=useMemo(()=>document?validateGrammarImport(document,mapping,entries):null,[document,mapping,entries])
  const errors=document?validateGrammarMapping(mapping,document.columnCount):[]
  function invalidate(){setDocument(null);setMapping(emptyGrammarMapping());setError('')}
  function navigate(target:ImportStep){
    if(loading||busy||discard||completed!==null)return
    const next=resolveImportNavigation({currentStep:step,targetStep:target,text,options,document,mapping,parse:parseGrammarImport,suggestMapping:suggestGrammarMapping,validateMapping:validateGrammarMapping,hasValidRows:(doc,map)=>validateGrammarImport(doc,map,entries).summary.valid>0})
    if(next.preparedSource){setDocument(next.preparedSource.document);setMapping(next.preparedSource.mapping)}
    setStep(next.step);setError(next.error??'')
  }
  function close(){
    if(submitting.current||loading)return
    if(completed!==null||!text.trim())onClose()
    else if(discard)setDiscard(false)
    else setDiscard(true)
  }
  async function save(){
    if(submitting.current||blocked||loading||discard||!result||errors.length||!result.summary.valid)return
    submitting.current=true;setBusy(true);setError('')
    try{
      const batch=buildGrammarImportBatch(result,folderIds,()=>crypto.randomUUID())
      await onImport(batch)
      setCompleted({imported:batch.length,duplicates:result.summary.duplicate,invalid:result.summary.invalid,destinations:folderIds.length?[...folderIds]:[CUSTOM_CONTENT_FOLDER_ID]})
    }catch(e){setError(e instanceof Error?e.message:String(e))}
    finally{submitting.current=false;setBusy(false)}
  }
  const canContinue=step===0?!!text.trim()&&!loading:step===1?!!document&&!errors.length:step===2?!!result?.summary.valid:false
  return <>
    <dialog ref={dialogRef} className="import-dialog" aria-labelledby={titleId}
      onKeyDownCapture={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!event.repeat)close()}}}
      onCancel={event=>{event.preventDefault();event.stopPropagation();close()}}
      onClose={()=>{const dialog=dialogRef.current;if(dialog?.isConnected&&!dialog.open){dialog.showModal();close()}}}>
      <div className="import-dialog-header">
        <div><h2 id={titleId}>{completed?'Import complete':'Import grammar'}</h2>
          <p>{completed?'Your grammar library has been updated.':'Add multiple grammar entries to your library.'}</p></div>
        <button type="button" className="icon-button" aria-label="Close import dialog" disabled={loading||busy} onClick={close}><X size={20}/></button>
      </div>
      <ImportStepper steps={['Source','Mapping','Preview','Folders']} currentStep={step} completed={!!completed} disabled={!!completed||busy||loading||blocked} onStep={navigate}/>
      <div ref={bodyRef} className="import-dialog-body">
        {!completed&&<div className="import-source-panel" hidden={step!==0}>
          <ImportSourceStep text={text} onTextChange={value=>{setText(value);invalidate()}} options={options} onOptionsChange={value=>{setOptions(value);invalidate()}} onLoadingChange={setLoading}
            title="Grammar source" description="Paste grammar directly or upload a supported file." label="Grammar data" placeholder={'Grammar\tMeaning\tFormation\n〜ながら\tWhile doing\tVerb: Verb stem + ながら'}
            hint="Japanese and English meaning are required." example={{text:GRAMMAR_IMPORT_EXAMPLE,label:'Load Example',hint:'Try a sample grammar list'}}
            fileMessages={{emptyText:'The selected file contains no grammar data.',emptyWorksheet:'The selected worksheet contains no grammar data.'}}/>
        </div>}
        {!completed&&step===1&&document&&<ImportMappingStep document={document} mapping={mapping} fields={GRAMMAR_IMPORT_FIELDS} errors={errors} title="Map grammar columns" description="Match the columns in your source to the grammar fields." onChange={value=>{setMapping(value);setError('')}} onReset={()=>{setMapping(suggestGrammarMapping(document));setError('')}}/>}
        {!completed&&step===2&&result&&<ImportPreviewStep result={result} columns={columns} title="Review grammar" description="Review your grammar before importing. Duplicate and invalid entries will be skipped." emptyMessage="No grammar rows match this filter.">
          {result.summary.valid===0?<div className="error-notice" role="alert">There are no valid grammar entries to import. Return to the Source or Mapping step to make corrections.</div>:<div className="import-information"><strong>{result.summary.valid.toLocaleString()} {result.summary.valid===1?'grammar entry is':'grammar entries are'} ready to import.</strong><p>Duplicate and invalid entries will not be added to your grammar library.</p></div>}
        </ImportPreviewStep>}
        {!completed&&step===3&&result&&<section className="import-step-content">
          <div className="import-step-heading"><h3>Choose folder assignments</h3><p>All imported grammar will receive the same folder assignments.</p></div>
          <fieldset className="grammar-import-assignment" disabled={busy||blocked}><GrammarFolderAssignment nodes={nodes} selectedIds={folderIds} onChange={setFolderIds}/></fieldset>
          <div className="import-folder-summary">
            <div className="import-folder-summary-card ready"><CheckCircle2 size={20} aria-hidden="true"/><strong>{result.summary.valid.toLocaleString()}</strong><span>{result.summary.valid===1?'Grammar entry ready to import':'Grammar entries ready to import'}</span></div>
            <div className="import-folder-summary-card"><Layers size={20} aria-hidden="true"/><strong>{(result.summary.valid*2).toLocaleString()}</strong><span>Flashcards will be generated automatically.</span></div>
            <div className="import-folder-summary-card skipped"><ListFilter size={20} aria-hidden="true"/><strong>{(result.summary.duplicate+result.summary.invalid).toLocaleString()}</strong><span>{result.summary.duplicate.toLocaleString()} {result.summary.duplicate===1?'duplicate entry':'duplicate entries'} and {result.summary.invalid.toLocaleString()} {result.summary.invalid===1?'invalid entry':'invalid entries'} will be skipped.</span></div>
          </div>
        </section>}
        {completed&&<section className="import-completion" aria-live="polite">
          <div className="import-completion-heading"><div className="import-completion-icon"><CheckCircle2 size={34}/></div><h3>Grammar successfully imported</h3><p>Your new grammar and flashcards have been added to your library.</p></div>
          <div className="import-completion-grid">
            <div className="import-completion-card"><strong>{completed.imported.toLocaleString()}</strong><span>Grammar imported</span></div>
            <div className="import-completion-card"><strong>{(completed.imported*2).toLocaleString()}</strong><span>Flashcards created</span></div>
            <div className="import-completion-card skipped"><strong>{completed.duplicates.toLocaleString()}</strong><span>Duplicates skipped</span></div>
            <div className="import-completion-card skipped"><strong>{completed.invalid.toLocaleString()}</strong><span>Invalid rows skipped</span></div>
          </div>
          <div className="import-destinations"><h4>Imported into</h4>{completed.destinations.map(id=><div key={id} className="import-destination-row"><Folder size={17} className="import-destination-icon" aria-hidden="true"/><span>{getFolderPath(nodes,id)}</span></div>)}</div>
          <div className="import-information"><strong>Your existing progress is preserved.</strong><p>Imported grammar has been added to the selected folders. Existing grammar entries, flashcards, and review history have not been modified.</p></div>
        </section>}
        {blocked&&!completed&&<p role="alert" className="error-notice">Reload and inspect your library before trying another import.</p>}
        {error&&<div role="alert" className="error-notice">{error}</div>}
      </div>
      <div className="import-dialog-footer">
        {completed?<><div className="import-footer-left"><small>{completed.imported.toLocaleString()} grammar {completed.imported===1?'entry':'entries'} imported</small></div>
          <div className="import-footer-actions">{onImportAnother&&<button type="button" className="secondary-button" disabled={blocked||busy} onClick={onImportAnother}><Plus size={16}/> Import another list</button>}<button type="button" className="primary-button" onClick={onClose}><Check size={16}/> Done</button></div></>:<>
          <div className="import-footer-left"><button type="button" className="secondary-button" disabled={loading||busy} onClick={close}>Cancel</button><small>Step {step+1} of 4</small></div>
          <div className="import-footer-actions">
            {step>0&&<button type="button" className="secondary-button" disabled={loading||busy} onClick={()=>navigate((step-1) as ImportStep)}><ArrowLeft size={15}/> Back</button>}
            {step<3?<button type="button" className="primary-button" disabled={!canContinue||blocked||loading||busy} onClick={()=>navigate((step+1) as ImportStep)}>Continue <ArrowRight size={15}/></button>:<button type="button" className="primary-button" disabled={blocked||busy||loading||!result?.summary.valid||!!errors.length} onClick={save}><Download size={16}/> {busy?'Importing…':('Import '+(result?.summary.valid??0).toLocaleString()+' grammar '+(result?.summary.valid===1?'entry':'entries'))}</button>}
          </div>
        </>}
      </div>
    </dialog>
    {discard&&<ModalDialog role="alertdialog" dismissOnEscape={false} title="Discard this import?" onClose={()=>setDiscard(false)}
      actions={<><button type="button" className="secondary-button" onClick={()=>setDiscard(false)}>Keep editing</button><button type="button" className="primary-button app-modal-discard" onClick={onClose}>Discard import</button></>}>
      <p>Your source text, column mappings, and folder selections will be lost. No grammar from this unfinished import will be saved.</p>
    </ModalDialog>}
  </>
}
