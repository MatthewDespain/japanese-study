import StructuredImportDialog from '../../../../shared/import/components/StructuredImportDialog'
import type { ImportPreviewColumn } from '../../../../shared/import/components/ImportPreviewStep'
import InlineFuriganaText from '../../../../shared/japanese/InlineFuriganaText'
import type { FolderNode } from '../../../../shared/folders/types'
import type { GrammarEntry,GrammarInput } from '../../types/grammar'
import type { GrammarCreateInput } from '../../storage/grammarRepository'
import { GRAMMAR_IMPORT_FIELDS,GRAMMAR_IMPORT_EXAMPLE,emptyGrammarMapping,parseGrammarImport,suggestGrammarMapping,validateGrammarMapping,validateGrammarImport,buildGrammarImportBatch } from '../grammarImport'

const columns:ImportPreviewColumn<GrammarInput,string>[]=[
  {key:'grammar',label:'Grammar',className:'import-japanese',render:r=><InlineFuriganaText text={r.input.grammar}/>},
  {key:'meaning',label:'Meaning',render:r=><InlineFuriganaText text={r.input.meaning}/>},
  {key:'formation',label:'Formation',render:r=>r.input.formations.map(f=><div key={f.id}><strong>{f.customCategory??f.category}: </strong><InlineFuriganaText text={f.rule}/></div>)},
  {key:'jlpt',label:'JLPT',render:r=>r.input.jlpt??'—'},
  {key:'optional',label:'Additional information',render:r=><>{r.input.explanation&&<div className="grammar-import-multiline"><InlineFuriganaText text={r.input.explanation}/></div>}{r.input.examples.map(e=><div key={e.id}><InlineFuriganaText text={e.japanese}/> {e.english&&<> — <InlineFuriganaText text={e.english}/></>}</div>)}</>}
]

export default function GrammarImportDialog(props:{entries:readonly GrammarEntry[];nodes:FolderNode[];initialFolders:readonly string[];blocked:boolean;onImport:(rows:GrammarCreateInput[])=>Promise<void>;onClose:()=>void;onImportAnother?:()=>void}) {
  return <StructuredImportDialog {...props} module="grammar" fields={GRAMMAR_IMPORT_FIELDS} columns={columns}
    example={GRAMMAR_IMPORT_EXAMPLE} placeholder={'Grammar\tMeaning\tFormation\n〜ながら\tWhile doing\tVerb: Verb stem + ながら'}
    hint="Japanese and English meaning are required." emptyMapping={emptyGrammarMapping}
    parse={parseGrammarImport} suggestMapping={suggestGrammarMapping} validateMapping={validateGrammarMapping}
    validate={validateGrammarImport} buildBatch={buildGrammarImportBatch}/>
}
