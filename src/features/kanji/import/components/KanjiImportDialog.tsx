import StructuredImportDialog from '../../../../shared/import/components/StructuredImportDialog'
import type { ImportPreviewColumn } from '../../../../shared/import/components/ImportPreviewStep'
import type { FolderNode } from '../../../../shared/folders/types'
import type { KanjiEntry } from '../../types/kanji'
import type { KanjiCreateInput } from '../../storage/kanjiRepository'
import NotesText from '../../../../shared/library/notes/NotesText'
import { isJLPTLevel } from '../../../../shared/data/jlptLevels'
import { KANJI_IMPORT_FIELDS,KANJI_IMPORT_EXAMPLE,emptyKanjiMapping,parseKanjiImport,suggestKanjiMapping,validateKanjiMapping,validateKanjiImport,buildKanjiImportBatch } from '../kanjiImport'
import type { KanjiImportPreviewInput } from '../kanjiImport'

const columns:ImportPreviewColumn<KanjiImportPreviewInput,string>[]=[
  {key:'character',label:'Kanji',className:'import-japanese',render:r=><span lang="ja">{r.input.character||'—'}</span>},
  {key:'meaning',label:'Meaning',render:r=>r.input.meaning||'—'},
  {key:'onyomi',label:"On'yomi",render:r=><span lang="ja">{r.input.onyomi.join(' / ')||'—'}</span>},
  {key:'kunyomi',label:"Kun'yomi",render:r=><span lang="ja">{r.input.kunyomi.join(' / ')||'—'}</span>},
  {key:'jlpt',label:'JLPT',render:r=>isJLPTLevel(r.input.jlpt)?<span className={'grammar-jlpt '+r.input.jlpt.toLowerCase()}>{r.input.jlpt}</span>:r.input.jlpt||'—'},
  {key:'notes',label:'Notes',render:r=>r.input.notes?<NotesText text={r.input.notes}/>: '—'}
]

export default function KanjiImportDialog(props:{entries:readonly KanjiEntry[];nodes:FolderNode[];initialFolders:readonly string[];blocked:boolean;onImport:(rows:KanjiCreateInput[])=>Promise<void>;onClose:()=>void;onImportAnother?:()=>void}) {
  return <StructuredImportDialog {...props} module="kanji" fields={KANJI_IMPORT_FIELDS} columns={columns}
    example={KANJI_IMPORT_EXAMPLE} placeholder={"Kanji\tMeaning\tOn'yomi\tKun'yomi\tJLPT\n父\tFather\tフ\tちち / とう\tN5"}
    hint="Kanji and English meaning are required." emptyMapping={emptyKanjiMapping}
    parse={parseKanjiImport} suggestMapping={suggestKanjiMapping} validateMapping={validateKanjiMapping}
    validate={validateKanjiImport} buildBatch={buildKanjiImportBatch}/>
}
