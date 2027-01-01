import { summarizeImportRows, getValidImportInputs } from '../../../shared/import/validationSummary'
import { createEmptyColumnMapping, createHeaderLookup, readMappedField, suggestHeaderMapping, validateImportMapping } from '../../../shared/import/columnMapping'
import { parseImportDocument } from '../../../shared/import/delimitedText'
import type { ColumnMapping, ImportFieldDefinition, ImportParseOptions, ImportValidationResult, ParsedImportDocument } from '../../../shared/import/types'
import { normalizeKanjiCharacter } from '../domain/kanjiIdentity'
import { splitKanjiReadingText } from '../domain/kanjiReadings'
import { validateKanjiInput } from '../domain/kanjiValidation'
import type { KanjiEntry, KanjiInput } from '../types/kanji'
import type { KanjiCreateInput } from '../storage/kanjiRepository'

export type KanjiImportField = 'character'|'meaning'|'onyomi'|'kunyomi'|'jlpt'|'notes'
/** Invalid preview rows can preserve an unrecognized JLPT label without casting
 * it to a canonical level. Only validated KanjiInput reaches storage. */
export type KanjiImportPreviewInput = Omit<KanjiInput,'jlpt'> & {jlpt?:string}
export const KANJI_IMPORT_FIELDS: readonly ImportFieldDefinition<KanjiImportField>[] = [
  {id:'character',label:'Kanji',required:true,aliases:['kanji','character','japanese','japanese character','漢字']},
  {id:'meaning',label:'English meaning',required:true,aliases:['meaning','english','english meaning','definition','意味']},
  {id:'onyomi',label:"On'yomi",required:false,aliases:['onyomi',"on'yomi",'on’yomi','on yomi',"on'yomi (chinese reading)",'on’yomi (chinese reading)','on reading','on readings','chinese reading','chinese readings','音読み','音読']},
  {id:'kunyomi',label:"Kun'yomi",required:false,aliases:['kunyomi',"kun'yomi",'kun’yomi','kun yomi',"kun'yomi (japanese reading)",'kun’yomi (japanese reading)','kun reading','kun readings','japanese reading','japanese readings','訓読み','訓読']},
  {id:'jlpt',label:'JLPT',required:false,aliases:['jlpt','jlpt level','level','日本語能力試験']},
  {id:'notes',label:'Notes',required:false,aliases:['notes','note','explanation','description','備考','説明']}
]
const getHeaderField=createHeaderLookup(KANJI_IMPORT_FIELDS)
export const emptyKanjiMapping=()=>createEmptyColumnMapping(KANJI_IMPORT_FIELDS)
export function parseKanjiImport(text:string,options:ImportParseOptions={}) {
  return parseImportDocument(text,options,{getHeaderField,requiredHeaderFields:['character','meaning']})
}
export function suggestKanjiMapping(document:ParsedImportDocument) {
  const mapping=suggestHeaderMapping(document,KANJI_IMPORT_FIELDS,getHeaderField)
  if(!document.hasHeader) KANJI_IMPORT_FIELDS.forEach((f,i)=>{if(i<document.columnCount)mapping[f.id]=i})
  return mapping
}
export const validateKanjiMapping=(mapping:ColumnMapping<KanjiImportField>,count:number)=>validateImportMapping(mapping,count,KANJI_IMPORT_FIELDS)

/** One pass over the library and source. Only valid rows reserve exact kanji
 * identities; never fold Unicode compatibility variants into other characters. */
export function validateKanjiImport(document:ParsedImportDocument,mapping:ColumnMapping<KanjiImportField>,existing:readonly Pick<KanjiEntry,'character'>[]):ImportValidationResult<KanjiImportPreviewInput> {
  const characters=new Set(existing.map(e=>normalizeKanjiCharacter(e.character)))
  const mappingErrors=validateKanjiMapping(mapping,document.columnCount)
  const rows:ImportValidationResult<KanjiImportPreviewInput>['rows']=[]
  for(const row of document.rows){
    const field=(id:KanjiImportField)=>readMappedField(row,mapping[id])
    const jlpt=field('jlpt').normalize('NFKC').toUpperCase()
    const notes=field('notes')
    const input:KanjiImportPreviewInput={
      ...(notes?{notes}:{}),
      character:field('character'),meaning:field('meaning'),
      onyomi:splitKanjiReadingText(field('onyomi')),kunyomi:splitKanjiReadingText(field('kunyomi')),
      ...(jlpt?{jlpt}:{})
    }
    const validated=validateKanjiInput(input)
    const issues=mappingErrors.map(message=>({code:'mapping',message,severity:'error' as const}))
    if(row.cells.length>document.columnCount)issues.push({code:'extra-columns',message:'This row has more cells than the source header or first row. Quote cells containing separators.',severity:'error'})
    if(!validated.ok)issues.push(...validated.issues.map(i=>({code:i.code,message:i.path+': '+i.message,severity:'error' as const})))
    const character=normalizeKanjiCharacter(input.character)
    const status=issues.length?'invalid':characters.has(character)?'duplicate':'valid'
    if(status==='duplicate')issues.push({code:'duplicate-character',message:'This kanji already exists in the library or an earlier valid row.',severity:'error'})
    if(status==='valid')characters.add(character)
    rows.push({rowNumber:row.rowNumber,input:validated.ok?validated.value:input,status,issues})
  }
  return {rows,summary:summarizeImportRows(rows)}
}

export function buildKanjiImportBatch(result:ImportValidationResult<KanjiImportPreviewInput>,folderIds:readonly string[],newId:()=>string):KanjiCreateInput[] {
  return getValidImportInputs(result).map(input=>{
    const validated=validateKanjiInput(input)
    if(!validated.ok)throw new Error('The import preview is no longer valid.')
    return {id:newId(),input:validated.value,folderIds:[...folderIds]}
  })
}

export const KANJI_IMPORT_EXAMPLE=[
  ['Kanji','Meaning',"On'yomi","Kun'yomi",'JLPT','Notes'],
  ['父','Father','フ','ちち / とう','N5','**Family**'],
  ['山','Mountain','サン','やま','N5',''],
  ['生','Life, birth','セイ / ショウ','い / う / なま','N5','']
].map(row=>row.join('\t')).join('\n')
