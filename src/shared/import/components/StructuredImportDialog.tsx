import { useEffect,useId,useMemo,useRef,useState } from 'react'
import { ArrowLeft,ArrowRight,Check,CheckCircle2,Download,Folder,Layers,ListFilter,Plus,X } from 'lucide-react'
import ModalDialog from '../../components/ModalDialog'
import { DISCARD_ESCAPE_DELAY_MS } from '../../components/discardEscape'
import ImportStepper from './ImportStepper'
import ImportSourceStep from './ImportSourceStep'
import ImportMappingStep from './ImportMappingStep'
import ImportPreviewStep from './ImportPreviewStep'
import type { ImportPreviewColumn } from './ImportPreviewStep'
import { getImportSourceRowRange } from '../delimitedText'
import { resolveImportNavigation } from '../navigation'
import type { ImportStep } from '../navigation'
import type { ColumnMapping,ImportFieldDefinition,ImportParseOptions,ImportValidationResult,ParsedImportDocument } from '../types'
import FolderAssignmentPanel from '../../folders/components/FolderAssignmentPanel'
import { selectStructuredEntryFolder } from '../../folders/structuredEntryFolderSelection'
import { allowsExplicitMembership } from '../../folders/repository/sharedFolderDomain'
import { getFolderPath } from '../../folders/tree'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../folders/types'
import type { FolderNode } from '../../folders/types'

interface Props<Field extends string,Input,Existing,BatchRow> {
  module:'grammar'|'kanji'
  fields:readonly ImportFieldDefinition<Field>[]
  columns:readonly ImportPreviewColumn<Input,string>[]
  example:string
  placeholder:string
  hint:string
  emptyMapping:()=>ColumnMapping<Field>
  parse:(text:string,options:ImportParseOptions)=>ParsedImportDocument
  suggestMapping:(document:ParsedImportDocument)=>ColumnMapping<Field>
  validateMapping:(mapping:ColumnMapping<Field>,count:number)=>string[]
  validate:(document:ParsedImportDocument,mapping:ColumnMapping<Field>,existing:readonly Existing[])=>ImportValidationResult<Input>
  buildBatch:(result:ImportValidationResult<Input>,folderIds:readonly string[],newId:()=>string)=>BatchRow[]
  entries:readonly Existing[]
  nodes:FolderNode[]
  initialFolders:readonly string[]
  blocked:boolean
  onImport:(rows:BatchRow[])=>Promise<void>
  onClose:()=>void
  onImportAnother?:()=>void
}

/** Shared structured-study import shell. Domain mapping, validation, preview
 * columns and typed batch construction remain feature adapters. */
export default function StructuredImportDialog<Field extends string,Input,Existing,BatchRow>({
  module,fields,columns,example,placeholder,hint,emptyMapping,parse,suggestMapping,validateMapping,validate,buildBatch,
  entries,nodes,initialFolders,blocked,onImport,onClose,onImportAnother
}:Props<Field,Input,Existing,BatchRow>) {
  const title=module==='grammar'?'Grammar':'Kanji'
  const [text,setText]=useState('')
  const [sourceSelection,setSourceSelection]=useState<{start:number;end:number}|null>(null)
  const [options,setOptions]=useState<ImportParseOptions>({delimiter:'auto',hasHeader:'auto'})
  const [document,setDocument]=useState<ParsedImportDocument|null>(null)
  const [mapping,setMapping]=useState(emptyMapping)
  const [step,setStep]=useState<ImportStep>(0)
  const [folderIds,setFolderIds]=useState(()=>[...new Set(initialFolders)].filter(id=>allowsExplicitMembership(module,nodes.find(n=>n.id===id))))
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

  const result=useMemo(()=>document?validate(document,mapping,entries):null,[document,mapping,entries,validate])
  const errors=document?validateMapping(mapping,document.columnCount):[]
  const assignmentError=folderIds.filter(id=>nodes.find(n=>n.id===id)?.type==='lesson').length>1
  function invalidate(){setDocument(null);setMapping(emptyMapping());setError('')}
  function editSourceRow(rowNumber:number){
    if(!document||loading||busy||discard)return
    setSourceSelection(getImportSourceRowRange(text,document.delimiter,rowNumber))
    setStep(0);setError('')
  }
  function navigate(target:ImportStep){
    if(loading||busy||discard||completed!==null||(blocked&&target>step))return
    setSourceSelection(null)
    const next=resolveImportNavigation({currentStep:step,targetStep:target,text,options,document,mapping,parse,suggestMapping,validateMapping,hasValidRows:(doc,map)=>validate(doc,map,entries).summary.valid>0})
    if(next.preparedSource){setDocument(next.preparedSource.document);setMapping(next.preparedSource.mapping)}
    setStep(next.step);setError(next.error??'')
  }
  function close(){
    if(submitting.current||loading||discard)return
    if(completed!==null||!text.trim())onClose()
    else setDiscard(true)
  }
  async function save(){
    if(submitting.current||blocked||loading||discard||assignmentError||!result||errors.length||!result.summary.valid)return
    submitting.current=true;setBusy(true);setError('')
    try{
      const batch=buildBatch(result,folderIds,()=>crypto.randomUUID())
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
        <div><h2 id={titleId}>{completed?'Import complete':'Import '+module}</h2>
          <p>{completed?'Your '+module+' library has been updated.':'Add multiple '+module+' entries to your library.'}</p></div>
        <button type="button" className="icon-button" aria-label="Close import dialog" disabled={loading||busy} onClick={close}><X size={20}/></button>
      </div>
      <ImportStepper steps={['Source','Mapping','Preview','Folders']} currentStep={step} completed={!!completed} disabled={!!completed||busy||loading||blocked} onStep={navigate}/>
      <div ref={bodyRef} className="import-dialog-body">
        {!completed&&<div className="import-source-panel" hidden={step!==0}>
          <ImportSourceStep sourceSelection={sourceSelection} text={text} onTextChange={value=>{setText(value);invalidate()}} options={options} onOptionsChange={value=>{setOptions(value);invalidate()}} onLoadingChange={setLoading}
            title={title+" source"} description={"Paste "+module+" directly or upload a supported file."} label={title+" data"} placeholder={placeholder}
            hint={hint} example={{text:example,label:'Load Example',hint:'Try a sample '+module+' list'}}
            fileMessages={{emptyText:'The selected file contains no '+module+' data.',emptyWorksheet:'The selected worksheet contains no '+module+' data.'}}/>
        </div>}
        {!completed&&step===1&&document&&<ImportMappingStep document={document} mapping={mapping} fields={fields} errors={errors} title={"Map "+module+" columns"} description={"Match the columns in your source to the "+module+" fields."} onChange={value=>{setMapping(value);setError('')}} onReset={()=>{setMapping(suggestMapping(document));setError('')}}/>}
        {!completed&&step===2&&result&&<ImportPreviewStep onEditSourceRow={editSourceRow} result={result} columns={columns} title={"Review "+module} description={"Review your "+module+" before importing. Duplicate and invalid entries will be skipped."} emptyMessage={"No "+module+" rows match this filter."}>
          {result.summary.valid===0?<div className="error-notice" role="alert">There are no valid {module} entries to import. Return to the Source or Mapping step to make corrections.</div>:<div className="import-information"><strong>{result.summary.valid.toLocaleString()} {result.summary.valid===1?module+' entry is':module+' entries are'} ready to import.</strong><p>Duplicate and invalid entries will not be added to your {module} library.</p></div>}
        </ImportPreviewStep>}
        {!completed&&step===3&&result&&<section className="import-step-content">
          <div className="import-step-heading"><h3>Choose folder assignments</h3><p>All imported {module} will receive the same folder assignments.</p></div>
          <fieldset className={module==='grammar'?'structured-import-assignment grammar-import-assignment':'structured-import-assignment'} disabled={busy||blocked}>
            {assignmentError&&<p className="error-notice" role="alert">Choose one academic lesson before saving.</p>}
            <FolderAssignmentPanel nodes={nodes} selectedIds={folderIds} moduleName={module}
              getSelectionKind={node=>node.type==='lesson'?'single':node.type==='custom'?'multiple':null}
              handleSelect={id=>setFolderIds(old=>selectStructuredEntryFolder(module,nodes,old,id))}
              removeAssignment={id=>setFolderIds(old=>old.filter(value=>value!==id))}/>
          </fieldset>
          <div className="import-folder-summary">
            <div className="import-folder-summary-card ready"><CheckCircle2 size={20} aria-hidden="true"/><strong>{result.summary.valid.toLocaleString()}</strong><span>{result.summary.valid===1?title+' entry ready to import':title+' entries ready to import'}</span></div>
            <div className="import-folder-summary-card"><Layers size={20} aria-hidden="true"/><strong>{(result.summary.valid*2).toLocaleString()}</strong><span>Flashcards will be generated automatically.</span></div>
            <div className="import-folder-summary-card skipped"><ListFilter size={20} aria-hidden="true"/><strong>{(result.summary.duplicate+result.summary.invalid).toLocaleString()}</strong><span>{result.summary.duplicate.toLocaleString()} {result.summary.duplicate===1?'duplicate entry':'duplicate entries'} and {result.summary.invalid.toLocaleString()} {result.summary.invalid===1?'invalid entry':'invalid entries'} will be skipped.</span></div>
          </div>
        </section>}
        {completed&&<section className="import-completion" aria-live="polite">
          <div className="import-completion-heading"><div className="import-completion-icon"><CheckCircle2 size={34}/></div><h3>{title} successfully imported</h3><p>Your new {module} and flashcards have been added to your library.</p></div>
          <div className="import-completion-grid">
            <div className="import-completion-card"><strong>{completed.imported.toLocaleString()}</strong><span>{title} imported</span></div>
            <div className="import-completion-card"><strong>{(completed.imported*2).toLocaleString()}</strong><span>Flashcards created</span></div>
            <div className="import-completion-card skipped"><strong>{completed.duplicates.toLocaleString()}</strong><span>Duplicates skipped</span></div>
            <div className="import-completion-card skipped"><strong>{completed.invalid.toLocaleString()}</strong><span>Invalid rows skipped</span></div>
          </div>
          <div className="import-destinations"><h4>Imported into</h4>{completed.destinations.map(id=><div key={id} className="import-destination-row"><Folder size={17} className="import-destination-icon" aria-hidden="true"/><span>{getFolderPath(nodes,id)}</span></div>)}</div>
          <div className="import-information"><strong>Your existing progress is preserved.</strong><p>Imported {module} has been added to the selected folders. Existing {module} entries, flashcards, and review history have not been modified.</p></div>
        </section>}
        {blocked&&!completed&&<p role="alert" className="error-notice">Reload and inspect your library before trying another import.</p>}
        {error&&<div role="alert" className="error-notice">{error}</div>}
      </div>
      <div className="import-dialog-footer">
        {completed?<><div className="import-footer-left"><small>{completed.imported.toLocaleString()} {module} {completed.imported===1?'entry':'entries'} imported</small></div>
          <div className="import-footer-actions">{onImportAnother&&<button type="button" className="secondary-button" disabled={blocked||busy} onClick={onImportAnother}><Plus size={16}/> Import another list</button>}<button type="button" className="primary-button" onClick={onClose}><Check size={16}/> Done</button></div></>:<>
          <div className="import-footer-left"><button type="button" className="secondary-button" disabled={loading||busy} onClick={close}>Cancel</button><small>Step {step+1} of 4</small></div>
          <div className="import-footer-actions">
            {step>0&&<button type="button" className="secondary-button" disabled={loading||busy} onClick={()=>navigate((step-1) as ImportStep)}><ArrowLeft size={15}/> Back</button>}
            {step<3?<button type="button" className="primary-button" disabled={!canContinue||blocked||loading||busy} onClick={()=>navigate((step+1) as ImportStep)}>Continue <ArrowRight size={15}/></button>:<button type="button" className="primary-button" disabled={blocked||busy||loading||assignmentError||!result?.summary.valid||!!errors.length} onClick={save}><Download size={16}/> {busy?'Importing…':('Import '+(result?.summary.valid??0).toLocaleString()+' '+module+' '+(result?.summary.valid===1?'entry':'entries'))}</button>}
          </div>
        </>}
      </div>
    </dialog>
    {discard&&<ModalDialog role="alertdialog" escapeDelayMs={DISCARD_ESCAPE_DELAY_MS} onEscape={onClose} title="Discard this import?" onClose={()=>setDiscard(false)}
      actions={<><button type="button" className="secondary-button" onClick={()=>setDiscard(false)}>Keep editing</button><button type="button" className="primary-button app-modal-discard" onClick={onClose}>Discard import</button></>}>
      <p>Your source text, column mappings, and folder selections will be lost. No {module} from this unfinished import will be saved. Press Escape again to discard, or choose Keep editing.</p>
    </ModalDialog>}
  </>
}
