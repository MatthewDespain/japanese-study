import { renderToStaticMarkup } from 'react-dom/server'
import { useState } from 'react'
import { studyTabShortcut } from '../../../../shared/navigation/studyPageTabConfig'
import StudyPageTabs from '../../../../shared/navigation/StudyPageTabs'
import { buildLibraryFolderTags } from '../../../../shared/library/folderTags'
import LibraryFolderTags from '../../../../shared/library/components/LibraryFolderTags'
import { createBuiltInFolders } from '../../../../shared/folders/tree'
import { createFolderSelectionStore } from '../../../../shared/folders/folderSelectionStore'
import { summarizeCardSort } from '../../../../shared/study/metadata/cardSortSummary'
import { createGrammarCard } from '../../storage/grammarRecords'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import type { FolderNode } from '../../../../shared/folders/types'
import GrammarLibrary from '../components/GrammarLibrary'
import { useGrammarLibrary } from '../hooks/useGrammarLibrary'
import type { GrammarSnapshot } from '../hooks/useGrammarLibrary'
import { projectModuleFolders } from '../../../../shared/folders/repository/sharedFolderDomain'
import { membershipRecordId } from '../../../../shared/storage/repository/validation'

import LibraryTable from '../../../../shared/library/components/LibraryTable'
import { useRowSelection } from '../../../../shared/library/useRowSelection'
import type { GrammarEntry } from '../../types/grammar'
import { getGrammarLibraryEntries, formationLabel } from '../utils/grammarLibraryView'
import GrammarStudyProgress from '../components/GrammarStudyProgress'
import { studyEntryMenuActions } from '../../../../shared/library/studyEntryMenuActions'
import GrammarEntryDetails from '../components/GrammarEntryDetails'
import GrammarExplanation from '../components/GrammarExplanation'
import { formatGrammarDescription } from '../utils/grammarDescriptionFormatting'
import GrammarStudyDetails from '../../study/components/GrammarStudyDetails'
import GrammarEntryDialog from '../components/GrammarEntryDialog'
import GrammarImportDialog from '../../import/components/GrammarImportDialog'

export function runGrammarLibraryTests() {
  let passed=0,failed=0
  const check=(name:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error(name)}}
  const make=(id:string,grammar:string,meaning:string,jlpt?:GrammarEntry['jlpt']):GrammarEntry=>({
    id,grammar,meaning,jlpt,createdAt:1,updatedAt:1,formations:[{id:'r',category:'verb',rule:'Plain form'}],
    examples:[{id:'ex',japanese:'今日[きょう]',english:'ExampleOnly'}],explanation:'**ExplanationOnly**'
  })
  const rows=[make('a','間[あいだ]に','During','N4'),make('b','〜ながら','While','N3'),make('c','〜です','Be','N5'),make('d','〜か','Question')]
  const folders=new Map([['a',['f1','f2']],['b',['f2']],['c',['f1']],['d',['root:custom']]])
  const view=(q='',selected=['f1','f2','root:custom'],levels:Parameters<typeof getGrammarLibraryEntries>[4]=[],sort:Parameters<typeof getGrammarLibraryEntries>[5]={field:'position',direction:'asc'})=>getGrammarLibraryEntries(rows,folders,selected,q,levels,sort).map(e=>e.id).join(',')
  check('All selected folders deduplicate membership',view()==='a,b,c,d')
  check('Folder filter includes selected entries only',view('', ['f1'])==='a,c')
  check('Empty folder selection returns nothing',view('',[])==='')
  check('Custom Content fallback participates',view('', ['root:custom'])==='d')
  check('Plain Japanese search strips ruby annotations',view('間に')==='a')
  check('Kana reading matches annotated grammar',view('あいだに')==='a')
  check('Romaji reading matches annotated grammar',view('aidani')==='a')
  check('English meaning matches case insensitive',view('DURING')==='a')
  check('Formation text is searchable',view('plain form')==='a,b,c,d')
  check('Explanation not searchable',view('ExplanationOnly')==='')
  check('Examples not searchable',view('ExampleOnly')==='')
  check('JLPT metadata not searchable',view('N4')==='')
  check('JLPT multiple selection',view('',undefined,['N4','N5'])==='a,c')
  check('Unspecified level independently filterable',view('',undefined,['unspecified'])==='d')
  check('Search and folder and level intersect',view('During',['f2'],['N4'])==='a')
  check('Ascending JLPT order, unspecified last',view('',undefined,[],{field:'jlpt',direction:'asc'})==='c,a,b,d')
  check('Descending JLPT order, unspecified last',view('',undefined,[],{field:'jlpt',direction:'desc'})==='b,a,c,d')
  check('Position descending reverses original order',view('',undefined,[],{field:'position',direction:'desc'})==='d,c,b,a')
  check('Sorting preserves input order',rows.map(e=>e.id).join(',')==='a,b,c,d')
  check('Custom formation category displayed',formationLabel({id:'r',category:'custom',customCategory:'Special',rule:'Rule'})==='Special')
  check('Exception formation category displayed',formationLabel({id:'r',category:'exceptions',rule:'Rule'})==='Exceptions')
  const detail=renderToStaticMarkup(<GrammarEntryDetails entry={rows[0]}/>)
  check('Expanded detail includes formation/explanation/example', ['Plain form','ExplanationOnly','ExampleOnly'].every(v=>detail.includes(v)))
  check('Expanded details omit redundant JLPT and edit controls',!detail.includes('JLPT:')&&!detail.includes('Edit grammar')&&!detail.includes('grammar-detail-footer'))
  check('Example list preserves accessible list semantics without visual markers',detail.includes('<ul class="grammar-examples" role="list"><li>'))
  check('Example contains ruby markup',detail.includes('<ruby')&&detail.includes('<rt>きょう</rt>'))
  const compactDetails=renderToStaticMarkup(<GrammarEntryDetails entry={rows[0]} rowHeight={20}/>)
  check('Detail component applies compact scale without removing content',compactDetails.includes('--grammar-detail-density:0.6')&&compactDetails.includes('--grammar-detail-font-scale:0.6')&&compactDetails.includes('Plain form')&&compactDetails.includes('ExampleOnly'))
  const studyDetails=renderToStaticMarkup(<GrammarStudyDetails entry={rows[0]} rowHeight={20}/>)
  check('Practice details use exactly the same compact detail markup',studyDetails.includes(compactDetails))
  check('Default Practice shares the exact default Library detail markup',renderToStaticMarkup(<GrammarStudyDetails entry={rows[0]}/>).includes(detail)&&detail.includes('--grammar-detail-density:1'))
  const longExample='This longer translation should take up the entire available line without hiding the next sentence.'
  const multipleExamples=renderToStaticMarkup(<GrammarEntryDetails entry={{...rows[0],examples:[...rows[0].examples,{id:'ex2',japanese:'明日',english:longExample},{id:'ex3',japanese:'昨日',english:'Yesterday'}]}}/>)
  check('Responsive examples preserve independent ordered Japanese/English pairs',multipleExamples.includes(longExample)&&multipleExamples.indexOf('ExampleOnly')<multipleExamples.indexOf(longExample)&&multipleExamples.indexOf(longExample)<multipleExamples.indexOf('Yesterday')&&(multipleExamples.match(/<li>/g)||[]).length===3)
  const explanation=renderToStaticMarkup(<GrammarExplanation text={'**Bold**\n*Italic*\n- 今日[きょう]\n- Second\n\n1. Number\n2. Two\n<script>alert(1)</script>'}/>)
  check('Bold and italic markup',explanation.includes('<strong>')&&explanation.includes('<em>'))
  check('Bullet and ordered list markup',explanation.includes('<ul>')&&explanation.includes('<ol>'))
  check('Inline ruby in explanation',explanation.includes('<rt>きょう</rt>'))
  check('HTML is escaped',!explanation.includes('<script>')&&explanation.includes('&lt;script&gt;'))
  function Table() {
    const selection=useRowSelection({allIds:rows.map(r=>r.id),visibleIds:rows.map(r=>r.id)})
    const [expanded]=useState('a')
    return <LibraryTable entries={rows} columns={[{id:'grammar',label:'Grammar',render:e=>e.grammar}]} sort={{field:'grammar',direction:'asc'}} onSort={()=>{}} label="Grammar" selection={selection} getEntryId={e=>e.id} getRowLabel={e=>e.grammar}
      renderExpandedRow={e=>e.id===expanded?<div>Detail</div>:null} getExpandedRowId={e=>'details-'+e.id}/>
  }
  const table=renderToStaticMarkup(<Table/>)
  check('Expansion is a separate full-width row',table.includes('class="library-expanded-row" id="details-a"')&&table.includes('colSpan="1"'))
  check('Expanded row does not enter keyboard selection target set',(table.match(/data-entry-id=/g)||[]).length===4)
  check('Only requested row expanded',(table.match(/library-expanded-row/g)||[]).length===1)
  const nodes: FolderNode[] = [...createBuiltInFolders(),
    {id:'f1',name:'Topic 10',type:'custom',parentId:'root:custom'},
    {id:'f2',name:'Topic 2',type:'custom',parentId:'root:custom'}]
  const lessons=nodes.filter(n=>n.type==='lesson')
  const tags=buildLibraryFolderTags(nodes,new Map([['a',['f1',lessons[1].id,'f2',lessons[0].id,'f1']],['d',['root:custom']]]))
  check('Shared folder tags use academic order, then natural custom path order',tags.get('a')?.map(tag=>tag.id).join(',')===[lessons[0].id,lessons[1].id,'f2','f1'].join(','))
  check('Shared folder tags expose complete path',tags.get('a')?.[2].path==='Custom Content / Topic 2')
  check('Shared fallback tag stays distinguishable',tags.get('d')?.[0].kind==='fallback')
  const chips=renderToStaticMarkup(<LibraryFolderTags tags={tags.get('a')??[]}/>)
  check('Shared tag renderer uses folder icons, academic style and overflow toggle',chips.includes('library-folder-tag-academic')&&chips.includes('lucide-folder')&&chips.includes('Show 2 additional folder assignments')&&chips.includes('>+2<'))
  const tabs=renderToStaticMarkup(<StudyPageTabs activeTab="practice" onChange={()=>{}} label="Grammar sections"/>)
  check('Shared navigation renders Library, Practice and Review with one active button',['Library','Practice','Review'].every(label=>tabs.includes('>'+label+'<'))&&(tabs.match(/aria-pressed="true"/g)||[]).length===1)
  const shortcut={key:'ArrowRight',ctrlKey:true,shiftKey:false,altKey:false,metaKey:false,defaultPrevented:false,repeat:false,isComposing:false,keyCode:39}
  check('Ctrl+Right advances one tab and stops at end',studyTabShortcut('library',shortcut,false)==='practice'&&studyTabShortcut('practice',shortcut,false)==='review'&&studyTabShortcut('review',shortcut,false)===null)
  check('Ctrl+Left moves back and does not wrap',studyTabShortcut('review',{...shortcut,key:'ArrowLeft'},false)==='practice'&&studyTabShortcut('library',{...shortcut,key:'ArrowLeft'},false)===null)
  check('Shortcut ignores typing/modal/write lock, repeat, modifiers and plain arrows',studyTabShortcut('library',shortcut,true)===null&&studyTabShortcut('library',{...shortcut,repeat:true},false)===null&&studyTabShortcut('library',{...shortcut,shiftKey:true},false)===null&&studyTabShortcut('library',{...shortcut,ctrlKey:false},false)===null)
  check('Navigation advertises keyboard shortcut',tabs.includes('aria-keyshortcuts="Control+ArrowLeft Control+ArrowRight"'))
  const entryForm=renderToStaticMarkup(<GrammarEntryDialog entry={rows[0]} entries={rows} nodes={nodes} initialFolders={[lessons[0].id,lessons[1].id]} pending={false} blocked={false} onSave={async()=>{}} onClose={()=>{}}/>)
  check('Grammar details use the vocabulary entry form layout and typography',entryForm.includes('class="vocab-form-grid grammar-form"')&&entryForm.includes('class="vocab-entry-heading"')&&entryForm.includes('class="vocab-footer-note"'))
  check('Grammar assignments use the common destination panel',entryForm.includes('class="vocab-folder-assignment-field grammar-form-folders"')&&entryForm.includes('class="vocabulary-folder-assignment"')&&entryForm.includes('Selected destinations')&&(entryForm.match(/class="assignment-remove-button"/g)||[]).length===2)
  check('Grammar and meaning have compact single-line fields', (entryForm.match(/class="grammar-one-line"/g)||[]).length===2&&entryForm.includes('placeholder="While doing"'))
  check('Explanation retains text without preview or separate recall override',entryForm.includes('class="entry-notes-input"')&&entryForm.includes('**ExplanationOnly**')&&!entryForm.includes('grammar-preview')&&!entryForm.includes('Japanese recall answer'))
  check('JLPT level follows examples',entryForm.indexOf('JLPT level')>entryForm.indexOf('Example sentences'))
  const newForm=renderToStaticMarkup(<GrammarEntryDialog entries={rows} nodes={nodes} initialFolders={[]} pending={false} blocked={false} onSave={async()=>{}} onClose={()=>{}}/>)
  check('No formation editor on new entry',!newForm.includes('Formation rule *')&&newForm.includes('Add rule'))
  check('Formation and examples share single-row autosizing inputs and editor headings', (entryForm.match(/<textarea class="grammar-detail-input"/g)||[]).length===3&&(entryForm.match(/class="grammar-editor-title"/g)||[]).length===2)
  check('Notes heading labels textarea and contains toolbar in Add and Edit',[entryForm,newForm].every(form=>form.includes('class="entry-notes-heading"><h3 id=')&&form.includes('>Notes</h3>')&&form.includes('aria-label="Notes formatting"')&&!form.includes('Explanation and usage')))
  check('Toolbar has four accessible controls in requested order',[entryForm,newForm].every(form=>['Bold','Italic','Bullet list','Numbered list'].every((label,i,labels)=>form.includes('aria-label="'+label+'"')&&(i===0||form.indexOf('aria-label="'+labels[i-1]+'"')<form.indexOf('aria-label="'+label+'"')))))
  check('JLPT divider uses same grammar section class in Add and Edit',[entryForm,newForm].every(form=>form.includes('class="form-field grammar-form-section"><span id="grammar-jlpt-label">JLPT level</span>')))
  const numbered=formatGrammarDescription('First\nSecond',0,12,'numbered')
  check('Numbered selection creates sequential Markdown list',numbered.value==='1. First\n2. Second')
  check('Numbered toolbar inserts initial marker and places caret after it',JSON.stringify(formatGrammarDescription('',0,0,'numbered'))===JSON.stringify({value:'1. ',start:3,end:3}))
  check('Existing numbered list continues from previous item',formatGrammarDescription('1. First\n',9,9,'numbered').value==='1. First\n2. ')
  check('Formatting within line preserves full line and caret',JSON.stringify(formatGrammarDescription('First',2,2,'numbered'))===JSON.stringify({value:'1. First',start:5,end:5}))
  check('Selection ending on next line does not change next line',formatGrammarDescription('First\nSecond',0,6,'numbered').value==='1. First\nSecond')
  check('List format replaces old markers rather than duplicating',formatGrammarDescription('- First\n- Second',0,16,'numbered').value==='1. First\n2. Second')
  check('Bullet format still supports selected lines',formatGrammarDescription('1. First\n2. Second',0,18,'bullet').value==='- First\n- Second')
  check('Bold and italic still wrap selections and preserve caret',formatGrammarDescription('First',0,5,'bold').value==='**First**'&&formatGrammarDescription('First',0,5,'italic').value==='*First*')
  const orderedMarkup=renderToStaticMarkup(<GrammarExplanation text={numbered.value}/>)
  check('Numbered source renders as accessible ordered list',orderedMarkup.includes('<ol><li><span class="furigana-text">First</span></li><li><span class="furigana-text">Second</span></li></ol>'))
  check('JLPT choices carry level colors', ['n1','n2','n3','n4','n5'].every(level=>entryForm.includes('class="grammar-jlpt '+level+'"')))
  const jlptInputs=entryForm.match(/<input[^>]*name="grammar-jlpt"[^>]*>/g)??[]
  check('Five ordered JLPT checkboxes',jlptInputs.length===5&&jlptInputs.every((input,index)=>input.includes('type="checkbox"')&&input.includes('value="N'+(5-index)+'"')))
  check('Editing selects only the saved level',jlptInputs.filter(input=>input.includes('checked=""')).length===1&&jlptInputs[1]?.includes('checked=""')===true)
  check('New grammar leaves level optional',!(newForm.match(/<input[^>]*name="grammar-jlpt"[^>]*>/g)??[]).some(input=>input.includes('checked=""')))
  check('Empty details omit empty Formation card',!renderToStaticMarkup(<GrammarEntryDetails entry={{...rows[0],formations:[],examples:[],explanation:undefined}}/>).includes('<h3>Formation</h3>'))
  const emptyDetails=renderToStaticMarkup(<GrammarEntryDetails entry={{...rows[0],formations:[],examples:[],explanation:undefined}}/>)
  check('Empty grammar details show Notes with an em dash',emptyDetails.includes('<h3>Notes</h3>')&&emptyDetails.includes('>—</p>')&&!emptyDetails.includes('No additional information'))
  const importForm=renderToStaticMarkup(<GrammarImportDialog entries={rows} nodes={nodes} initialFolders={[]} blocked={false} onImport={async()=>{}} onClose={()=>{}}/>)
  check('Grammar import matches vocabulary wizard structure', ['import-dialog','import-dialog-header','import-stepper','import-dialog-body','import-dialog-footer','import-footer-left','import-footer-actions'].every(name=>importForm.includes('class="'+name+'"')))
  check('Grammar import uses matching progress language and continue control',importForm.includes('Step 1 of 4')&&importForm.includes('Add multiple grammar entries to your library.')&&importForm.includes('Continue')&&importForm.includes('Paste grammar directly or upload a supported file.'))
  check('Grammar source copy matches request',importForm.includes('<strong>Load Example</strong>')&&importForm.includes('<small>Try a sample grammar list</small>')&&!importForm.includes('Use one formation rule per line')&&importForm.includes('Japanese and English meaning are required. Press Tab to insert a column separator.'))
  const storedRows=rows.map((entry,position)=>({...entry,position}))
  const membership={id:membershipRecordId('a',lessons[0].id),entryId:'a',folderId:lessons[0].id,position:0}
  const projection=projectModuleFolders('grammar',nodes,storedRows,[membership],()=>[])
  const snapshot:GrammarSnapshot={...projection,module:'grammar',revision:'r',folderRevision:'f',grammarRevision:'r',nodes,cards:[],settings:undefined}
  const viewStore = createFolderSelectionStore()
  function Library() {
    const controller=useGrammarLibrary()
    const folders=useFolderSelection(nodes,viewStore)
    return <GrammarLibrary snapshot={snapshot} controller={controller} folders={folders} rowHeight={60} onRowHeightChange={()=>{}}/>
  }
  const library=renderToStaticMarkup(<Library/>)
  check('Grammar Library no longer has outer card surface',library.includes('class="study-library grammar-library"')&&!library.includes('class="card grammar-library"'))
  check('Grammar header has shared row-height slider and actions',library.includes('id="grammar-row-height"')&&library.includes('value="60"')&&library.includes('>Import</button>')&&!library.includes('> Export<')&&library.includes('Add grammar'))
  check('Grammar query, JLPT filter and sort share toolbar',/class="library-toolbar"[\s\S]*aria-label="Search grammar"[\s\S]*aria-label="Filter by JLPT level"[\s\S]*aria-label="Sort by"/.test(library)&&library.includes('All JLPT levels'))
  check('Grammar JLPT checkboxes not visible in folder pane or closed filter',!library.includes('grammar-level-filters')&&!library.includes('pos-picker-inline')&&!library.includes('pos-picker-dropdown'))
  check('Grammar row height is applied via shared layout',library.includes('--library-row-height:60px'))
  check('Grammar folders column renders academic and fallback tags',library.includes('library-folder-tag-academic')&&library.includes('library-folder-tag-fallback'))
  check('Default sort is date added descending',library.includes('value="createdAt" selected=""')&&library.includes('aria-label="Sort ascending"'))
  check('Standard sort menu has exactly six options', (library.match(/<select aria-label="Sort by">([\s\S]*?)<\/select>/)?.[1].match(/<option /g)||[]).length===6 &&
    ['Alphabetical (Japanese)','Alphabetical (English)','Date added','Next review','Current interval','Folders'].every(label=>library.includes('>'+label+'</option>')))
  check('Flagged checkbox is available',/class="folder-explorer"[\s\S]*class="explorer-tree"[\s\S]*class="folder-flagged-section"[\s\S]*Flagged only[\s\S]*<\/aside>/.test(library))
  check('Folder selection controls render',library.includes('class="folder-selection-actions"')&&library.includes('>Select All</button>')&&library.includes('>Clear</button>'))
  check('Expansion chevron remains a labelled accessible button',library.includes('class="icon-button grammar-expand"')&&library.includes('aria-expanded="false"')&&library.includes('aria-label="Expand 間に"'))
  check('Formation omitted from summary table', !/<thead>[\s\S]*?Formation[\s\S]*?<\/thead>/.test(library))
  check('Expansion control is in trailing cell', /class="grammar-expand-cell"><button[^>]*aria-expanded="false"[\s\S]*?<\/td><\/tr>/.test(library))
  check('Expanded sections are distinct panels', (detail.match(/class="grammar-detail-section"/g)||[]).length===3&&['Formation','Notes','Examples'].every(label=>detail.includes('<h3>'+label+'</h3>')))
  check('Only JLPT and Folders cells are marked for direct editing', (library.match(/data-grammar-edit-cell="true"/g)||[]).length===2*(library.match(/data-entry-id=/g)||[]).length && library.includes('class="grammar-folders-cell"') && !/<td[^>]*grammar-meaning-cell[^>]*data-grammar-edit-cell/.test(library))
  check('Grammar reserves the trailing action-only header when filters are inactive',library.includes('library-column-heading-with-action library-column-action-only'))
  check('Grammar library uses the revised description',library.includes('Manage your grammar study materials.'))
  check('Clear filters hidden with default filters',!library.includes('>Clear Filters</button>'))
  viewStore.clear()
  const noFolders=renderToStaticMarkup(<Library/>)
  check('Cleared shared folders show Clear Filters and no results',noFolders.includes('>Clear Filters</button>')&&noFolders.includes('No matching grammar')&&!noFolders.includes('data-entry-id='))
  const sortingRows=[
    {...make('a','空[そら]','sky'),createdAt:30},
    {...make('b','海[うみ]','Ocean'),createdAt:10},
    {...make('c','朝[あさ]','AM'),createdAt:20},
    {...make('d','夜[よる]','night'),createdAt:40}
  ]
  const sortFolders=new Map([['a',[lessons[1].id]],['b',['f1']],['c',[lessons[0].id]],['d',['root:custom']]])
  const sortTags=buildLibraryFolderTags(nodes,sortFolders)
  const makeCard=(id:string, direction:'english-recall'|'japanese-recall', dueAt:number, intervalMinutes:number, flagged=false, suspended=false)=> {
    const card=createGrammarCard(id,direction,1,0)
    return {...card,dueAt,flagged,suspended,scheduling:{...card.scheduling,intervalMinutes}}
  }
  const summaries=summarizeCardSort([
    makeCard('a','english-recall',100,20),makeCard('a','japanese-recall',200,10,true),
    makeCard('b','english-recall',300,30),makeCard('b','japanese-recall',1,1,true,true),
    makeCard('c','english-recall',200,50)
  ],card=>card.entryId,card=>card.dueAt,card=>card.scheduling.intervalMinutes)
  const sorted=(field:Parameters<typeof getGrammarLibraryEntries>[5]['field'],direction:'asc'|'desc',flaggedOnly=false)=>getGrammarLibraryEntries(sortingRows,sortFolders,nodes.map(n=>n.id),'',[],{field,direction},{summaries,folderTags:sortTags,flaggedOnly}).map(e=>e.id).join(',')
  check('Date added desc is newest first',sorted('createdAt','desc')==='d,a,c,b')
  check('Date added asc is oldest first',sorted('createdAt','asc')==='b,c,a,d')
  check('Japanese uses bracketed reading rather than kanji spelling',sorted('grammar','asc')==='c,b,a,d')
  check('English sort uses case-insensitive English collation',sorted('meaning','asc')==='c,d,b,a')
  check('Next review uses earliest active card; missing last',sorted('nextReview','asc')==='a,c,b,d'&&sorted('nextReview','desc')==='b,c,a,d')
  check('Current interval uses shortest active card; missing last',sorted('interval','asc')==='a,b,c,d'&&sorted('interval','desc')==='c,b,a,d')
  check('Flagged filters include either recall direction including suspended',sorted('createdAt','desc',true)==='a,b')
  check('Folder order academic then custom then fallback',sorted('folders','asc')==='c,a,b,d'&&sorted('folders','desc')==='d,b,a,c')
  check('Flagged and folder and JLPT filters combine',getGrammarLibraryEntries(rows,folders,['f1'],'',['N4'],{field:'createdAt',direction:'asc'},{summaries,flaggedOnly:true}).map(e=>e.id).join(',')==='a')
  check('Grammar name uses shared Japanese entry typography',library.includes('class="library-entry-japanese" lang="ja"'))
  check('JLPT remains in the table after removing expanded footer',library.includes('class="grammar-jlpt n4"')&&library.includes('class="grammar-jlpt n5"'))
  let selectedAction=''
  const callbacks={onEdit:()=>{selectedAction='edit'},onProgress:()=>{selectedAction='progress'},onSelectAll:()=>{selectedAction='all'},onClear:()=>{selectedAction='clear'},onDelete:()=>{selectedAction='delete'}}
  const menu=studyEntryMenuActions({editLabel:'Edit grammar',count:1,canManage:true,...callbacks})
  check('Grammar menu matches Vocabulary actions in order without Organize',menu.map(action=>action.label).join('|')==='Edit grammar|Study progress|Select all displayed|Clear selection|Delete selected')
  menu[1].onSelect()
  check('Study progress menu action invokes its callback',selectedAction==='progress'&&!menu[1].disabled)
  const multiple=studyEntryMenuActions({editLabel:'Edit grammar',count:2,canManage:true,...callbacks})
  check('Multiple selection blocks single-entry actions, retains delete',!!multiple[0].disabled&&!!multiple[1].disabled&&!multiple[4].disabled)
  const locked=studyEntryMenuActions({editLabel:'Edit grammar',count:1,canManage:false,...callbacks})
  check('Storage lock blocks entry management and retains selection actions',!!locked[0].disabled&&!!locked[1].disabled&&!!locked[4].disabled&&!locked[2].disabled&&!locked[3].disabled)
  const progress=renderToStaticMarkup(<GrammarStudyProgress entry={rows[0]} cards={[
    makeCard('a','english-recall',100,4320),makeCard('a','japanese-recall',200,10,true,true),
    makeCard('b','english-recall',100,99)
  ]} onClose={()=>{}}/>)
  check('Study progress shows both Grammar intervals and entry date',['Study progress','Date added:','Japanese recall','English recall','10 minutes','3 days'].every(value=>progress.includes(value)))
  check('Progress displays inline furigana and meaning',progress.includes('<rt>あいだ</rt>')&&progress.includes('During'))
  check('Progress ignores unrelated cards',!progress.includes('1.65 hours'))
  check('Grammar progress shows existing status without mutation controls',progress.includes('Flagged')&&progress.includes('Suspended')&&!progress.includes('Reset progress')&&!progress.includes('Resume')&&!progress.includes('aria-label="Unflag'))
  const newProgress=renderToStaticMarkup(<GrammarStudyProgress entry={rows[0]} cards={[makeCard('a','english-recall',100,0)]} onClose={()=>{}}/>)
  check('New cards have an unscheduled interval label',newProgress.includes('Not yet scheduled'))
  const missingProgress=renderToStaticMarkup(<GrammarStudyProgress entry={rows[0]} cards={[]} onClose={()=>{}}/>)
  check('Missing cards are explicitly reported',missingProgress.includes('No flashcards available for this entry.'))
  return {passed,failed}
}
