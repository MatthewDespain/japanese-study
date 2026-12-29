import type { KanjiEntry, JLPTLevel } from '../../types/kanji'
import type { KanjiMetadata } from '../../reference/kanjiReferenceTypes'
import { compareKanjiGrade } from '../../reference/kanjiGradeOrder'
import { JLPT_LEVELS } from '../../../../shared/data/jlptLevels'
import { createSearchIndex } from '../../../../shared/library/searchIndex'
import { createLocaleComparator, createSortKey } from '../../../../shared/library/sortKeys'
import { normalizeSearch, getRomaji } from '../../../../shared/japanese/furigana'
import { compareLibraryFolders } from '../../../../shared/library/folderTags'
import type { OrderedLibraryFolderTag } from '../../../../shared/library/folderTags'
import { compareOptionalNumber } from '../../../../shared/study/metadata/cardSortSummary'
import type { CardSortSummary } from '../../../../shared/study/metadata/cardSortSummary'
import { filterLibraryEntries } from '../../../../shared/library/view'
import type { LibrarySort } from '../../../../shared/library/view'

export type KanjiSortField='grade'|'meaning'|'onyomi'|'kunyomi'|'jlpt'|'createdAt'|'position'|'nextReview'|'interval'|'folders'
export type KanjiLevel=JLPTLevel|'unspecified'
const searchText=createSearchIndex<KanjiEntry>(e=>[e.character,e.meaning,...e.onyomi,...e.kunyomi],
  fields=>normalizeSearch(fields.map(v=>[v,getRomaji(v)].join(' ')).join(' ')))
const meaningKey=createSortKey((e:KanjiEntry)=>e.meaning,v=>v)
const readingKey=(kind:'onyomi'|'kunyomi')=>createSortKey((e:KanjiEntry)=>e[kind].join('、'),normalizeSearch)
const onKey=readingKey('onyomi'),kunKey=readingKey('kunyomi')
const english=createLocaleComparator('en',{numeric:true,sensitivity:'base'})
const japanese=createLocaleComparator('ja',{numeric:true,sensitivity:'base'})
const emptyCatalog:ReadonlyMap<string,KanjiMetadata>=new Map()
export function getKanjiLibraryEntries<E extends KanjiEntry>(entries:readonly E[],folders:ReadonlyMap<string,readonly string[]>,selectedIds:readonly string[],query:string,levels:readonly KanjiLevel[],sort:LibrarySort<KanjiSortField>,options:{
  flaggedOnly?:boolean;summaries?:ReadonlyMap<string,CardSortSummary>;folderTags?:ReadonlyMap<string,readonly OrderedLibraryFolderTag[]>;catalog?:ReadonlyMap<string,KanjiMetadata>
}={}):E[] {
  const selected=new Set(selectedIds),levelSet=new Set(levels)
  const filtered=filterLibraryEntries(entries,normalizeSearch(query),(e,q)=>searchText(e).includes(q),e=>
    !!folders.get(e.id)?.some(id=>selected.has(id))&&(!levelSet.size||levelSet.has(e.jlpt??'unspecified'))&&(!options.flaggedOnly||!!options.summaries?.get(e.id)?.flagged))
  const sign=sort.direction==='asc'?1:-1
  if(sort.field==='position')return sign===1?filtered:filtered.reverse()
  return filtered.sort((a,b)=>{
    switch(sort.field){
      case 'grade':return compareKanjiGrade(a.character,b.character,options.catalog??emptyCatalog,sort.direction)
      case 'meaning':return sign*english(meaningKey(a),meaningKey(b))
      case 'onyomi':case 'kunyomi':{
        if(!!a[sort.field].length!==!!b[sort.field].length)return a[sort.field].length?-1:1
        const key=sort.field==='onyomi'?onKey:kunKey
        return sign*japanese(key(a),key(b))
      }
      case 'jlpt':return !!a.jlpt!==!!b.jlpt?(a.jlpt?-1:1):sign*((a.jlpt?JLPT_LEVELS.indexOf(a.jlpt):5)-(b.jlpt?JLPT_LEVELS.indexOf(b.jlpt):5))
      case 'createdAt':return sign*(a.createdAt-b.createdAt)
      case 'nextReview':case 'interval':return compareOptionalNumber(options.summaries?.get(a.id)?.[sort.field],options.summaries?.get(b.id)?.[sort.field],sort.direction)
      case 'folders':return sign*compareLibraryFolders(options.folderTags?.get(a.id)??[],options.folderTags?.get(b.id)??[])
      default:return 0
    }
  })
}
