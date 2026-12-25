import { summarizeImportRows, getValidImportInputs } from '../../../shared/import/validationSummary'
import { createEmptyColumnMapping, createHeaderLookup, normalizeImportText, readMappedField, suggestHeaderMapping, validateImportMapping } from '../../../shared/import/columnMapping'
import { parseImportDocument } from '../../../shared/import/delimitedText'
import type { ColumnMapping, ImportFieldDefinition, ImportParseOptions, ImportValidationResult, ParsedImportDocument } from '../../../shared/import/types'
import { FORMATION_CATEGORIES } from '../data/formationCategories'
import { validateGrammarInput } from '../domain/grammarValidation'
import { normalizeGrammarName } from '../domain/grammarIdentity'
import type { GrammarEntry, GrammarFormation, GrammarInput, JLPTLevel } from '../types/grammar'
import type { GrammarCreateInput } from '../storage/grammarRepository'

export type GrammarImportField = 'grammar'|'meaning'|'formation'|'jlpt'|'explanation'|'examples'|'japaneseAnswer'
export const GRAMMAR_IMPORT_FIELDS: readonly ImportFieldDefinition<GrammarImportField>[] = [
  {id:'grammar',label:'Grammar',required:true,aliases:['grammar','grammar point','name','文法']},
  {id:'meaning',label:'Meaning',required:true,aliases:['meaning','english','definition','意味']},
  {id:'formation',label:'Formation',required:true,aliases:['formation','formations','formation rules','接続']},
  {id:'jlpt',label:'JLPT',required:false,aliases:['jlpt','jlpt level','level']},
  {id:'explanation',label:'Explanation',required:false,aliases:['explanation','説明']},
  {id:'examples',label:'Examples',required:false,aliases:['examples','example','example sentences','例文']},
  {id:'japaneseAnswer',label:'Japanese Answer',required:false,aliases:['japanese answer','japaneseAnswer','recall answer']}
]
const getHeaderField=createHeaderLookup(GRAMMAR_IMPORT_FIELDS)
export const emptyGrammarMapping=()=>createEmptyColumnMapping(GRAMMAR_IMPORT_FIELDS)
export function parseGrammarImport(text:string,options:ImportParseOptions={}) {
  return parseImportDocument(text,options,{getHeaderField,requiredHeaderFields:['grammar','meaning','formation']})
}
export function suggestGrammarMapping(document:ParsedImportDocument) {
  const mapping=suggestHeaderMapping(document,GRAMMAR_IMPORT_FIELDS,getHeaderField)
  if(!document.hasHeader) GRAMMAR_IMPORT_FIELDS.forEach((f,i)=>{if(i<document.columnCount)mapping[f.id]=i})
  return mapping
}
export const validateGrammarMapping=(mapping:ColumnMapping<GrammarImportField>,count:number)=>validateImportMapping(mapping,count,GRAMMAR_IMPORT_FIELDS)

function lines(value:string){return value.split(/\r?\n/).filter(line=>line.trim())}
function formations(value:string):GrammarFormation[] {
  return lines(value).map((line,index)=>{
    const id='formation-'+(index+1)
    const colon=line.indexOf(':')
    const label=colon<0?'':line.slice(0,colon).trim()
    const custom=/^custom\s*\((.*)\)$/i.exec(label)
    if(custom)return {id,category:'custom',customCategory:custom[1].trim(),rule:line.slice(colon+1).trim()}
    const key=normalizeImportText(label)
    const category=FORMATION_CATEGORIES.find(c=>c.id===key||normalizeImportText(c.label)===key)
    if(category)return {id,category:category.id,...(category.id==='custom'?{customCategory:'General'}:{}),rule:line.slice(colon+1).trim()}
    return {id,category:'custom',customCategory:'General',rule:line.trim()}
  })
}
function examples(value:string) {
  return lines(value).map((line,index)=>{
    const separator=line.indexOf('|')
    return {id:'example-'+(index+1),japanese:(separator<0?line:line.slice(0,separator)).trim(),...(separator<0?{}:{english:line.slice(separator+1).trim()})}
  })
}

/** Preview is pure. Only valid rows reserve names; persisted entries always win. */
export function validateGrammarImport(document:ParsedImportDocument,mapping:ColumnMapping<GrammarImportField>,existing:readonly Pick<GrammarEntry,'grammar'>[]):ImportValidationResult<GrammarInput> {
  const names=new Set(existing.map(e=>normalizeGrammarName(e.grammar)))
  const mappingErrors=validateGrammarMapping(mapping,document.columnCount)
  const rows:ImportValidationResult<GrammarInput>['rows']=[]
  for(const row of document.rows){
    const field=(id:GrammarImportField)=>readMappedField(row,mapping[id])
    const jlpt=field('jlpt').normalize('NFKC').toUpperCase()
    const input:GrammarInput={grammar:field('grammar'),meaning:field('meaning'),formations:formations(field('formation')),examples:examples(field('examples')),
      ...(jlpt?{jlpt:jlpt as JLPTLevel}:{}),...(field('explanation')?{explanation:field('explanation')}:{}),...(field('japaneseAnswer')?{japaneseAnswer:field('japaneseAnswer')}: {})}
    const validated=validateGrammarInput(input)
    const issues=mappingErrors.map(message=>({code:'mapping',message,severity:'error' as const}))
    if(row.cells.length>document.columnCount)issues.push({code:'extra-columns',message:'This row has more cells than the source header. Quote cells containing separators.',severity:'error'})
    if(!validated.ok)issues.push(...validated.issues.map(i=>({code:i.code,message:i.path+': '+i.message,severity:'error' as const})))
    const name=normalizeGrammarName(input.grammar)
    const status=issues.length?'invalid':names.has(name)?'duplicate':'valid'
    if(status==='duplicate')issues.push({code:'duplicate-name',message:'A grammar entry with this name already exists in the library or an earlier valid row.',severity:'error'})
    if(status==='valid')names.add(name)
    rows.push({rowNumber:row.rowNumber,input:validated.ok?validated.value:input,status,issues})
  }
  return {rows,summary:summarizeImportRows(rows)}
}

export function buildGrammarImportBatch(result:ImportValidationResult<GrammarInput>,folderIds:readonly string[],newId:()=>string):GrammarCreateInput[] {
  return getValidImportInputs(result).map(input=>({id:newId(),input,folderIds:[...folderIds]}))
}

const sampleRows=[
  ['Grammar','Meaning','Formation','JLPT','Explanation','Examples','Japanese Answer'],
  ['〜ながら','While doing','Verb: Verb stem + ながら','N4','Two actions performed at the same time.','音楽[おん][がく]を聞[き]きながら勉強[べん][きょう]する。 | I study while listening to music.',''],
  ['〜そうだ (appearance)','Looks like','i-adjective: Remove い + そうだ\nna-adjective: Stem + そうだ\nExceptions: いい → よさそうだ','N4','**Appearance**, not hearsay.\n- Based on what you observe.','おいしそうだ。 | It looks delicious.\n雨[あめ]が降[ふ]りそうだ。 | It looks like rain.','〜そうだ']
]
export const GRAMMAR_IMPORT_EXAMPLE=sampleRows.map(row=>row.map(cell=>/[\t\n"]/.test(cell)?'"'+cell.replace(/"/g,'""')+'"':cell).join('\t')).join('\n')
