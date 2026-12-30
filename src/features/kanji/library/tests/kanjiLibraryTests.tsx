import { renderToStaticMarkup } from 'react-dom/server'
import { createBuiltInFolders } from '../../../../shared/folders/tree'
import { createFolderSelectionStore } from '../../../../shared/folders/folderSelectionStore'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { selectStructuredEntryFolder } from '../../../../shared/folders/structuredEntryFolderSelection'
import { projectModuleFolders } from '../../../../shared/folders/repository/sharedFolderDomain'
import { membershipRecordId } from '../../../../shared/storage/repository/validation'
import { summarizeCardSort } from '../../../../shared/study/metadata/cardSortSummary'
import { buildLibraryFolderTags } from '../../../../shared/library/folderTags'
import { createKanjiCard } from '../../storage/kanjiRecords'
import type { KanjiEntry } from '../../types/kanji'
import type { KanjiMetadata } from '../../reference/kanjiReferenceTypes'
import { getKanjiLibraryEntries } from '../utils/kanjiLibraryView'
import type { KanjiLevel, KanjiSortField } from '../utils/kanjiLibraryView'
import { fitReadingCount } from '../utils/fitReadingCount'
import KanjiEntryDialog from '../components/KanjiEntryDialog'
import KanjiImportDialog from '../../import/components/KanjiImportDialog'
import KanjiLibrary from '../components/KanjiLibrary'
import { useKanjiLibrary } from '../hooks/useKanjiLibrary'
import type { KanjiSnapshot } from '../hooks/useKanjiLibrary'

export function runKanjiLibraryTests(){
  let passed=0,failed=0
  function check(name:string,ok:boolean){if(ok)passed++;else{failed++;console.error(name)}}
  const rows:KanjiEntry[]=[
    {id:'a',character:'学',meaning:'Study',notes:'**Usage**',onyomi:['ガク'],kunyomi:['まな'],jlpt:'N5',createdAt:10,updatedAt:10},
    {id:'b',character:'海',meaning:'Ocean',onyomi:['カイ'],kunyomi:['うみ'],jlpt:'N4',createdAt:30,updatedAt:30},
    {id:'c',character:'叛',meaning:'Rebellion',onyomi:['ハン','ホン'],kunyomi:[],createdAt:20,updatedAt:20}
  ]
  const nodes=[...createBuiltInFolders(),{id:'custom',name:'Mine',type:'custom' as const,parentId:'root:custom'}]
  const lessons=nodes.filter(n=>n.type==='lesson')
  const membership=(entryId:string,folderId:string,position:number)=>({id:membershipRecordId(entryId,folderId),entryId,folderId,position})
  const memberships=[membership('a',lessons[0].id,0),membership('a','custom',1),membership('b',lessons[1].id,2)]
  const projection=projectModuleFolders('kanji',nodes,rows.map((e,position)=>({...e,position})),memberships,()=>[])
  const cards=[{...createKanjiCard('a','english-recall',10,0),flagged:true,dueAt:100},{...createKanjiCard('b','english-recall',30,1),dueAt:200}]
  const snapshot:KanjiSnapshot={...projection,module:'kanji',revision:'r',kanjiRevision:'r',folderRevision:'f',nodes,cards,settings:undefined}
  const catalog=new Map<string,KanjiMetadata>([['学',{character:'学',grade:1,strokeCount:8,radicalNumber:39}],['海',{character:'海',grade:2,strokeCount:9,radicalNumber:85}]])
  const summaries=summarizeCardSort(cards,c=>c.entryId,c=>c.dueAt,c=>c.scheduling.intervalMinutes)
  const tags=buildLibraryFolderTags(nodes,projection.effectiveFolderIds)
  const all=nodes.map(n=>n.id)
  const view=(q='',field:KanjiSortField='position',direction:'asc'|'desc'='asc',selected=all,levels:KanjiLevel[]=[],flaggedOnly=false)=>
    getKanjiLibraryEntries(rows,projection.effectiveFolderIds,selected,q,levels,{field,direction},{catalog,summaries,folderTags:tags,flaggedOnly}).map(e=>e.id).join(',')
  check('All rows once despite multiple folders',view()==='a,b,c')
  check('Kanji character search',view('学')==='a')
  check('English case independent',view('OCEAN')==='b')
  check('On reading searched by hiragana',view('がく')==='a')
  check('Kun reading searched by katakana',view('ウミ')==='b')
  check('Romaji search',view('gaku')==='a'&&view('umi')==='b')
  check('Any reading searchable',view('ホン')==='c')
  check('Folder subset',view('','position','asc',['custom'])==='a')
  check('Empty folder selection',view('','position','asc',[])==='')
  check('Default custom membership',view('','position','asc',['root:custom'])==='c')
  check('JLPT filter',view('','position','asc',all,['N4'])==='b')
  check('Unspecified filter',view('','position','asc',all,['unspecified'])==='c')
  check('Flagged filter',view('','position','asc',all,[],true)==='a')
  check('Grade asc unknown last',view('','grade')==='a,b,c')
  check('Grade desc unknown last',view('','grade','desc')==='b,a,c')
  check('Date added desc',view('','createdAt','desc')==='b,c,a')
  check('English asc',view('','meaning')==='b,c,a')
  check('On reading asc',view('','onyomi')==='b,a,c')
  check('Kun reading missing last',view('','kunyomi','desc').endsWith('c'))
  check('JLPT desc unknown last',view('','jlpt','desc')==='b,a,c')
  check('Due descending missing last',view('','nextReview','desc')==='b,a,c')
  check('Intervals missing last',view('','interval').endsWith('c'))
  check('Folder order fallback last',view('','folders').endsWith('c'))
  check('Academic replacement preserves custom',selectStructuredEntryFolder('kanji',nodes,[lessons[0].id,'custom'],lessons[1].id).join(',')===lessons[1].id+',custom')
  check('Academic toggles off',selectStructuredEntryFolder('kanji',nodes,[lessons[0].id,'custom'],lessons[0].id).join(',')==='custom')
  check('Custom independently toggles',selectStructuredEntryFolder('kanji',nodes,[lessons[0].id],'custom').length===2)
  check('Cannot assign directly to roots',selectStructuredEntryFolder('kanji',nodes,[],'root:usf').length===0)
  check('All readings fit exact width',fitReadingCount(65,[20,20,15],25,5)===3)
  check('Overflow reserves toggle',fitReadingCount(55,[20,20,15],25,5)===1)
  check('Narrow cell shows count only',fitReadingCount(30,[50,20],25,5)===0)
  check('Empty list',fitReadingCount(0,[],20,5)===0)
  const form=(entry?:KanjiEntry)=>renderToStaticMarkup(<KanjiEntryDialog entry={entry} entries={rows} nodes={nodes} initialFolders={[]} pending={false} blocked={false} onSave={async()=>{}} onClose={()=>{}}/>)
  const add=form(),edit=form(rows[0])
  check('Add dialog shared form geometry',add.includes('vocab-form-grid kanji-form')&&add.includes('vocab-folder-assignment-field'))
  check('Both required labels',add.includes('Kanji *')&&add.includes('English meaning *'))
  check('Reading field labels',add.includes('On&#x27;yomi (Chinese reading)')&&add.includes('Kun&#x27;yomi (Japanese reading)'))
  check('New placeholders use father example', ['父','Father','フ','ちち / とう'].every(value=>add.includes('placeholder="'+value+'"')))
  check('Both Add and Edit have two section dividers', [add,edit].every(markup=>(markup.match(/kanji-form-divider/g)||[]).length===2))
  check('Old reading hint is removed',!add.includes('Separate multiple readings'))
  check('Edit displays slash-separated readings',form(rows[2]).includes('value="ハン / ホン"'))
  check('Notes editor appears between readings and JLPT and preserves text',edit.includes('**Usage**')&&edit.indexOf('>Notes</h3>')>edit.indexOf('Kun&#x27;yomi (Japanese reading)')&&edit.indexOf('>Notes</h3>')<edit.indexOf('JLPT level'))
  check('Five JLPT choices', (add.match(/class="grammar-jlpt n[1-5]"/g)||[]).length===5)
  check('Edit form retains readings and meaning',edit.includes('value="ガク"')&&edit.includes('value="まな"')&&edit.includes('value="Study"'))
  check('Edit promises preserved progress',edit.includes('Existing flashcard progress and review history will be preserved.'))
  check('Add promises two cards',add.includes('Two flashcards will be generated automatically.'))
  const importForm=renderToStaticMarkup(<KanjiImportDialog entries={rows} nodes={nodes} initialFolders={[]} blocked={false} onImport={async()=>{}} onClose={()=>{}}/>)
  check('Kanji import matches shared wizard geometry',['import-dialog','import-dialog-header','import-stepper','import-dialog-body','import-dialog-footer','import-footer-actions'].every(name=>importForm.includes('class="'+name+'"')))
  check('Source step is adapted to Kanji',importForm.includes('Import kanji')&&importForm.includes('Kanji data')&&importForm.includes('Step 1 of 4'))
  check('Same source actions and keyboard guidance',importForm.includes('<strong>Load Example</strong>')&&importForm.includes('Try a sample kanji list')&&importForm.includes('Kanji and English meaning are required. Press Tab to insert a column separator.'))
  check('All four step names present',['Source','Mapping','Preview','Folders'].every(label=>importForm.includes('>'+label+'<')))
  check('No reference asset or stroke rendering in import',!importForm.includes('kanji-reference/')&&!importForm.includes('stroke-order'))
  const store=createFolderSelectionStore()
  const open=async()=>{throw new Error('SSR must never open storage')}
  function Harness(){
    const controller=useKanjiLibrary(open),folders=useFolderSelection(nodes,store)
    return <KanjiLibrary snapshot={snapshot} controller={controller} folders={folders} rowHeight={60} onRowHeightChange={()=>{}}/>
  }
  const html=renderToStaticMarkup(<Harness/>)
  check('Header has accessible help matching the Review tab',html.includes('Manage your kanji study materials.')&&html.includes('class="study-help-button" aria-haspopup="dialog"')&&html.includes('lucide-circle-help')&&html.includes('Data sources &amp; licenses')&&!html.includes('role="dialog"'))
  check('Shared library layout and purple module class',html.includes('study-library kanji-library')&&html.includes('--library-row-height:60px'))
  check('Kanji Library Import is enabled',/<button type="button" class="secondary-button">[^]*?<\/svg>Import<\/button>/.test(html)&&!html.includes('Kanji import will be available in K.3C'))
  check('Six expected headers', ['Kanji','Meaning','On’yomi','Kun’yomi','JLPT','Folders'].every(label=>html.includes('>'+label+'<')))
  check('Default date sort descending',html.includes('value="createdAt" selected=""')&&html.includes('aria-label="Sort ascending"'))
  check('Grade-school sort instead of Japanese alphabetical',html.includes('Grade-school order')&&!html.includes('Alphabetical (Japanese)'))
  check('Academic and custom fallback tags',html.includes('library-folder-tag-academic')&&html.includes('library-folder-tag-fallback'))
  check('Each row has a collapsed accessible expansion control',(html.match(/aria-expanded="false" aria-label="Expand [学海叛]"/g)||[]).length===3)
  check('Collapsed library has no expanded detail row',!html.includes('class="library-expanded-row"'))
  check('No stroke render or assets in collapsed library',!html.includes('kanji-reference/')&&!html.includes('stroke-order')&&!html.includes('diagram-packs'))
  check('Overflow reveal control for multiple readings',html.includes('Show 1 additional On’yomi readings'))
  check('Reading width measurement includes slash separator',html.includes('data-reading="true" lang="ja">/ ホン'))
  check('Reading separator width can force overflow',fitReadingCount(65,[20,30,25],25,5)===1)
  check('Shared folder controls',html.includes('>Select All</button>')&&html.includes('>Clear</button>'))
  check('Kanji rows are initially not draggable until selected',/<tr[^>]*draggable="false"[^>]*data-entry-id=/.test(html)&&!/<tr[^>]*draggable="true"[^>]*data-entry-id=/.test(html))
  check('Shared folder explorer supports creation',html.includes('aria-label="New folder"'))
  store.clear()
  const empty=renderToStaticMarkup(<Harness/>)
  check('Clear folders restores empty results and clear filters',empty.includes('No matching kanji')&&empty.includes('Clear Filters')&&!empty.includes('data-entry-id='))
  return {passed,failed}
}
