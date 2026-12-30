import { createBuiltInFolders } from '../../../shared/folders/tree'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../shared/folders/types'
import { getLibraryPage } from '../../../shared/library/pagination'
import { summarizeCardSort } from '../../../shared/study/metadata/cardSortSummary'
import { getKanjiLibraryEntries } from '../library/utils/kanjiLibraryView'
import { parseKanjiImport, suggestKanjiMapping, validateKanjiImport } from '../import/kanjiImport'
import { createKanjiCard, KANJI_RECALL_DIRECTIONS, validateStoredKanjiCards, validateStoredKanjiEntry } from '../storage/kanjiRecords'
import type { KanjiEntryRecord } from '../storage/kanjiRecords'
import type { KanjiMetadata } from '../reference/kanjiReferenceTypes'
import { isKanjiCharacter } from '../domain/kanjiIdentity'

const now=1798588800000
const maxEntries=10000
function create({size}:{size:number}){
  if(size>maxEntries)throw new Error('Kanji library benchmark supports up to '+maxEntries+' distinct synthetic characters.')
  const nodes=createBuiltInFolders(),lesson=nodes.find(n=>n.type==='lesson')!.id
  const entries:KanjiEntryRecord[]=Array.from({length:size},(_,i)=>{
    const character=String.fromCodePoint(0x4e00+i)
    if(!isKanjiCharacter(character))throw new Error('Invalid fixture character')
    return {id:'bench-'+i,position:i,createdAt:now+i,updatedAt:now+i,character,
      meaning:'Synthetic meaning '+(size-i),onyomi:['サン','セン'],kunyomi:['やま','かわ'],jlpt:i%2===0?'N5':'N3',
      notes:'**Synthetic note**'}
  })
  const cards=entries.flatMap((entry,i)=>KANJI_RECALL_DIRECTIONS.map((direction,j)=>createKanjiCard(entry.id,direction,now+i,i*2+j)))
  const effectiveFolderIds=new Map(entries.map((entry,i)=>[entry.id,[i%2===0?lesson:CUSTOM_CONTENT_FOLDER_ID]]))
  // Artificial reference data is deliberately unrelated to the real readings/grades.
  const catalog=new Map<string,KanjiMetadata>(entries.map((entry,i)=>[entry.character,{
    character:entry.character,grade:i%9===0?undefined:(i%6+1) as KanjiMetadata['grade'],strokeCount:i%20+1,radicalNumber:i%214+1,frequencyRank:null
  }]))
  const document=parseKanjiImport('Kanji\tMeaning\tOnyomi\tKunyomi\tJLPT\n'+entries.map(e=>[e.character,e.meaning,e.onyomi.join('/'),e.kunyomi.join('/'),e.jlpt].join('\t')).join('\n'))
  if(document.rows.length!==size)throw new Error('Import fixture truncated')
  const mapping=suggestKanjiMapping(document)
  return {entries,cards,nodes,effectiveFolderIds,catalog,document,mapping}
}
type Fixture=ReturnType<typeof create>
export const kanjiLibraryAcceptanceBenchmark={
  name:'Kanji Library acceptance (synthetic in-memory projections)',
  create,
  collections(fixture:Fixture){return {entries:fixture.entries,cards:fixture.cards,nodes:fixture.nodes,effectiveFolderIds:[...fixture.effectiveFolderIds]}},
  summarize(fixture:Fixture){return {entries:fixture.entries.length,cards:fixture.cards.length,historyRecords:0}},
  operations(fixture:Fixture){
    const all=fixture.nodes.map(n=>n.id)
    const {entries,cards,effectiveFolderIds,catalog,document,mapping}=fixture
    const search=()=>getKanjiLibraryEntries(entries,effectiveFolderIds,all,'yama',['N5'],{field:'meaning',direction:'asc'})
    const grade=()=>getKanjiLibraryEntries(entries,effectiveFolderIds,all,'',[],{field:'grade',direction:'asc'},{catalog})
    const page=()=>getLibraryPage(getKanjiLibraryEntries(entries,effectiveFolderIds,all,'',[],{field:'createdAt',direction:'desc'}),1,50)
    // Populate reusable search/sort keys before warm-search timings.
    if(search().length!==Math.ceil(entries.length/2)||grade().length!==entries.length||page().pageEntries.length!==Math.min(50,entries.length))throw new Error('Fixture result mismatch')
    if(validateKanjiImport(document,mapping,[]).summary.valid!==entries.length||validateKanjiImport(document,mapping,entries).summary.duplicate!==entries.length)throw new Error('Import fixture result mismatch')
    return [
      {name:'library-default-page',group:'library',run:page},
      {name:'library-search-warm',group:'library',run:search},
      {name:'library-grade-sort',group:'library',run:grade},
      {name:'card-sort-summary',group:'library',run:()=>summarizeCardSort(cards,c=>c.entryId,c=>c.dueAt,c=>c.scheduling.intervalMinutes)},
      {name:'import-preview-new',group:'library',run:()=>validateKanjiImport(document,mapping,[])},
      {name:'import-preview-duplicates',group:'library',run:()=>validateKanjiImport(document,mapping,entries)},
      {name:'validate-entries-and-cards',group:'integrity',run:()=>{entries.forEach(validateStoredKanjiEntry);validateStoredKanjiCards(entries,cards)}},
    ]
  }
}
