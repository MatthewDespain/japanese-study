import { useMemo,useRef,useState } from 'react'
import ModalDialog from '../../../../shared/components/ModalDialog'
import ImportStepper from '../../../../shared/import/components/ImportStepper'
import ImportSourceStep from '../../../../shared/import/components/ImportSourceStep'
import ImportMappingStep from '../../../../shared/import/components/ImportMappingStep'
import ImportPreviewStep from '../../../../shared/import/components/ImportPreviewStep'
import { resolveImportNavigation } from '../../../../shared/import/navigation'
import type { ImportStep } from '../../../../shared/import/navigation'
import type { ImportParseOptions,ParsedImportDocument } from '../../../../shared/import/types'
import FolderPicker from '../../../../shared/folders/components/FolderPicker'
import { allowsExplicitMembership } from '../../../../shared/folders/repository/sharedFolderDomain'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import type { FolderNode } from '../../../../shared/folders/types'
import InlineFuriganaText from '../../../../shared/japanese/InlineFuriganaText'
import type { GrammarEntry,GrammarInput } from '../../types/grammar'
import type { GrammarCreateInput } from '../../storage/grammarRepository'
import { GRAMMAR_IMPORT_FIELDS,GRAMMAR_IMPORT_EXAMPLE,emptyGrammarMapping,parseGrammarImport,suggestGrammarMapping,validateGrammarMapping,validateGrammarImport,buildGrammarImportBatch } from '../grammarImport'
import type { ImportPreviewColumn } from '../../../../shared/import/components/ImportPreviewStep'

const columns:ImportPreviewColumn<GrammarInput,string>[]=[
  {key:'grammar',label:'Grammar',render:r=><InlineFuriganaText text={r.input.grammar}/>},
  {key:'meaning',label:'Meaning',render:r=><InlineFuriganaText text={r.input.meaning}/>},
  {key:'formation',label:'Formation',render:r=>r.input.formations.map(f=><div key={f.id}><strong>{f.customCategory??f.category}: </strong><InlineFuriganaText text={f.rule}/></div>)},
  {key:'jlpt',label:'JLPT',render:r=>r.input.jlpt??'—'},
  {key:'optional',label:'Additional information',render:r=><>{r.input.japaneseAnswer&&<div>Recall: <InlineFuriganaText text={r.input.japaneseAnswer}/></div>}{r.input.explanation&&<div className="grammar-import-multiline"><InlineFuriganaText text={r.input.explanation}/></div>}{r.input.examples.map(e=><div key={e.id}><InlineFuriganaText text={e.japanese}/> {e.english&&<> — <InlineFuriganaText text={e.english}/></>}</div>)}</>}
]

export default function GrammarImportDialog({entries,nodes,initialFolders,blocked,onImport,onClose}:{entries:readonly GrammarEntry[];nodes:FolderNode[];initialFolders:readonly string[];blocked:boolean;onImport:(rows:GrammarCreateInput[])=>Promise<void>;onClose:()=>void}) {
  const [text,setText]=useState('')
  const [options,setOptions]=useState<ImportParseOptions>({delimiter:'auto',hasHeader:'auto'})
  const [document,setDocument]=useState<ParsedImportDocument|null>(null)
  const [mapping,setMapping]=useState(emptyGrammarMapping)
  const [step,setStep]=useState<ImportStep>(0)
  const [folderIds,setFolderIds]=useState([...initialFolders])
  const [loading,setLoading]=useState(false)
  const [busy,setBusy]=useState(false)
  const submitting=useRef(false)
  const [discard,setDiscard]=useState(false)
  const [error,setError]=useState('')
  const [completed,setCompleted]=useState<number|null>(null)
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
      setCompleted(batch.length)
    }catch(e){setError(e instanceof Error?e.message:String(e))}
    finally{submitting.current=false;setBusy(false)}
  }
  return <ModalDialog title={discard?'Discard grammar import?':completed!==null?'Import complete':'Import Grammar'} onClose={close} dismissOnEscape={!busy&&!loading}
    actions={discard?<><button className="secondary-button" onClick={()=>setDiscard(false)}>Keep editing</button><button className="primary-button app-modal-discard" onClick={onClose}>Discard Import</button></>:completed!==null?<button className="primary-button" onClick={onClose}>Done</button>:<>
      <button className="secondary-button" disabled={busy||loading} onClick={close}>Cancel</button>
      {step>0&&<button className="secondary-button" disabled={busy||loading} onClick={()=>navigate((step-1) as ImportStep)}>Back</button>}
      {step<3?<button className="primary-button" disabled={busy||loading} onClick={()=>navigate((step+1) as ImportStep)}>Next</button>:<button className="primary-button" disabled={blocked||busy||!result?.summary.valid||!!errors.length} onClick={save}>{busy?'Importing…':'Import '+(result?.summary.valid??0)+' grammar points'}</button>}
    </>}>
    <div className="grammar-import-wizard">
      {discard?<p>Your pasted data, column mapping and folder choices will be discarded. Nothing has been imported.</p>:completed!==null?<p role="status">{completed} grammar points imported. {completed*2} independent recall cards created.</p>:<>
        <ImportStepper steps={['Source','Mapping','Preview','Folders']} currentStep={step} completed={false} disabled={busy||loading} onStep={navigate}/>
        {error&&<p role="alert" className="error-notice">{error}</p>}
        {blocked&&<p role="alert" className="error-notice">Reload and inspect your library before trying another import.</p>}
        {step===0&&<ImportSourceStep text={text} onTextChange={value=>{setText(value);invalidate()}} options={options} onOptionsChange={value=>{setOptions(value);invalidate()}} onLoadingChange={setLoading}
          title="Choose source" description="Paste TSV or CSV data, or upload a spreadsheet. One row represents one grammar point." label="Grammar data" placeholder="Grammar, Meaning, Formation…" hint="Grammar, Meaning and Formation are required. Use inline brackets for furigana." example={{text:GRAMMAR_IMPORT_EXAMPLE,hint:'Use one formation rule per line: Verb: rule, Noun: rule, Custom (label): rule, etc. Unlabelled rules use General. Examples: one Japanese | English pair per line. Quote multiline TSV/CSV cells; Excel cells may contain line breaks.'}}/>}
        {step===1&&document&&<ImportMappingStep document={document} mapping={mapping} fields={GRAMMAR_IMPORT_FIELDS} errors={errors} title="Map columns" description="Match source columns to grammar fields." onChange={value=>{setMapping(value);setError('')}} onReset={()=>setMapping(suggestGrammarMapping(document))}/>}
        {step===2&&result&&<ImportPreviewStep result={result} columns={columns} title="Review grammar" description="Only valid rows will be imported. Existing grammar points are never overwritten." emptyMessage="No rows match this filter."/>}
        {step===3&&result&&<section className="import-step-content">
          <div className="import-step-heading"><h3>Assign folders</h3><p>Choose shared folders for all valid grammar points. Without a selection, entries appear in Custom Content.</p></div>
          <fieldset disabled={busy||blocked}><FolderPicker nodes={nodes} assignment={{selectedIds:folderIds,getSelectionKind:n=>allowsExplicitMembership('grammar',n)?'multiple':null,defaultFolderId:CUSTOM_CONTENT_FOLDER_ID}} onSelect={id=>setFolderIds(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])} label="Destination folders"/></fieldset>
          <div className="import-summary-grid"><div className="import-summary-card"><strong>{result.summary.valid}</strong><span>Grammar points ready</span></div><div className="import-summary-card"><strong>{result.summary.valid*2}</strong><span>Recall cards to create</span></div><div className="import-summary-card"><strong>{result.summary.duplicate+result.summary.invalid}</strong><span>Rows skipped ({result.summary.duplicate} duplicate, {result.summary.invalid} invalid)</span></div></div>
        </section>}
      </>}
    </div>
  </ModalDialog>
}
