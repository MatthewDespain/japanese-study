import { PARTS_OF_SPEECH, recognizePartOfSpeech } from '../../data/partsOfSpeech'
import { JLPT_LEVELS } from '../../data/jlptLevels'
import { ROOT_FOLDER_IDS } from '../../folders/types'
import { normalizeLibraryPreferences } from '../../library/libraryPreferences'
import { normalizeLibraryRowHeight, normalizeLibraryScroll, normalizeLibraryPageSize, normalizeLibraryPagination } from '../../library/libraryViewportValues'
import { normalizeStudyPreferences } from '../../study/engine/preferences'
import { createLibraryDefaults } from '../defaults/settingsDefaults'
import { STUDY_MODULES, LIBRARY_SORT_FIELDS } from '../domain/settingsTypes'
import type { DeviceSettings, SessionSettings, StudyModule, UserSettings } from '../domain/settingsTypes'
import { normalizeDeviceSettings, normalizeSessionSettings } from '../validation/settingsValidation'
import { record, isIdentifier } from '../validation/valueValidation'

export type ViewLayers={device:DeviceSettings;session:SessionSettings}
export type ViewLayer=keyof ViewLayers
export const FOLDER_PANE_KEY='japanese-study-folder-pane-preferences-v1'
export const EXPANSION_KEY='japanese-study-folder-expansion-v2'
export const LEGACY_EXPANSION_KEY='japanese-study-folder-expansion-v1'
export const SELECTION_KEY='japanese-study-shared-folder-selection-v1'
const PREFIX='japanese-study-'
const moduleKey=(module:StudyModule,suffix:string)=>PREFIX+module+'-'+suffix+'-v1'
const DIRECTIONS=['english-recall','japanese-recall'] as const
const DEFAULT_SORT={field:'createdAt',direction:'desc'} as const
const LEVELS=[...JLPT_LEVELS,'unspecified']
const STORAGE_KEYS=['library-preferences','library-row-height','library-scroll','library-pagination','library-page-size','practice-settings','active-tab'] as const
type Suffix=typeof STORAGE_KEYS[number]
function descriptor(key:string):{module:StudyModule;suffix:Suffix}|undefined{
  for(const module of STUDY_MODULES) for(const suffix of STORAGE_KEYS)
    if(key===moduleKey(module,suffix))return {module,suffix}
}
export function preferenceKeyAllowed(key:string){
  return key===FOLDER_PANE_KEY||key===EXPANSION_KEY||key===SELECTION_KEY||!!descriptor(key)
}
export function preferenceStorageKind(key:string):'local'|'session'{
  const d=descriptor(key)
  return d&&(d.suffix==='library-scroll'||d.suffix==='library-pagination')?'session':'local'
}
export function emptyViewLayers():ViewLayers{
  return {device:normalizeDeviceSettings(null),session:normalizeSessionSettings(null)}
}
function parse(raw:string|null):unknown{try{return raw===null?null:JSON.parse(raw)}catch{return null}}
function normalizedFilters(module:StudyModule,raw:unknown){
  return normalizeLibraryPreferences(raw,LIBRARY_SORT_FIELDS[module] as readonly string[],module==='vocabulary'?PARTS_OF_SPEECH:LEVELS,DEFAULT_SORT,
    module==='vocabulary'?value=>typeof value==='string'?recognizePartOfSpeech(value):undefined:undefined)
}
function folderWidth(raw:unknown){
  return typeof raw==='number'&&Number.isFinite(raw)?Math.min(520,Math.max(180,Math.round(raw))):280
}
function ids(value:unknown){
  return Array.isArray(value)?[...new Set(value.filter(isIdentifier).filter(id=>id!=='main'))]:undefined
}

/** Adapter from the original UI storage shapes to typed document fields.
 * Updates touch only the fields represented by the given control. */
export function applyPreference(layers:ViewLayers,key:string,raw:string):ViewLayers{
  const next=structuredClone(layers)
  const value=parse(raw)
  if(key===FOLDER_PANE_KEY){
    const v=record(value)
    next.device.appearance.folderWidth=folderWidth(v.width)
    next.session.folders.flaggedOnly=v.flaggedOnly===true
  }else if(key===EXPANSION_KEY){
    next.session.folders.expandedIds=ids(value)??[...ROOT_FOLDER_IDS]
  }else if(key===SELECTION_KEY){
    const row=record(value)
    next.session.folders.selectedIds=row.selection===null?null:ids(row.selection)??null
    next.session.folders.navigatedFolder=isIdentifier(row.navigatedFolder)?row.navigatedFolder:null
  }else{
    const d=descriptor(key)
    if(!d)throw new Error('Unknown preference key')
    const {module,suffix}=d
    const lib=next.session.library[module]
    const device=next.device.library[module]
    switch(suffix){
      case 'library-preferences': {
        const filters=normalizedFilters(module,value)
        // The module-specific sort is revalidated by normalizeSessionSettings.
        Object.assign(lib,filters)
        break
      }
      case 'library-row-height':device.textSize=normalizeLibraryRowHeight(value);break
      case 'library-page-size':device.pageSize=normalizeLibraryPageSize(value);break
      case 'library-scroll':lib.scroll=normalizeLibraryScroll(value);break
      case 'library-pagination':lib.page=normalizeLibraryPagination(value).page;break
      case 'active-tab':lib.activeTab=raw==='practice'||raw==='review'?raw:'library';break
      case 'practice-settings':{
        const v=normalizeStudyPreferences(value,{format:'flashcards',directions:['japanese-recall'],sort:'default',shuffle:false,alwaysShowReading:false},DIRECTIONS,['default'])
        next.session.practice[module]={format:v.format,recall:v.directions.length===2?'mixed':v.directions[0]==='english-recall'?'english':'japanese',alwaysShowReading:v.alwaysShowReading}
        break
      }
    }
  }
  return {device:normalizeDeviceSettings(next.device),session:normalizeSessionSettings(next.session)}
}

/** Read synchronous legacy API shapes from the already-hydrated typed cache.
 * Preserve the saved direction even when Typed Answer temporarily uses Japanese. */
export function readPreference(layers:ViewLayers,user:UserSettings,key:string):string|null{
  const {device,session}=layers
  if(key===LEGACY_EXPANSION_KEY)return null
  if(key===FOLDER_PANE_KEY)return JSON.stringify({width:device.appearance.folderWidth??user.appearance.folderWidth,flaggedOnly:session.folders.flaggedOnly??false})
  if(key===EXPANSION_KEY)return JSON.stringify(session.folders.expandedIds??ROOT_FOLDER_IDS)
  if(key===SELECTION_KEY)return JSON.stringify({selection:session.folders.selectedIds??null,navigatedFolder:session.folders.navigatedFolder??null})
  const d=descriptor(key)
  if(!d)return null
  const {module,suffix}=d
  const lib=session.library[module],layout=device.library[module],defaults=createLibraryDefaults<typeof module>(),p=session.practice[module],pd=user.practice[module]
  // Legacy user-configured library defaults remain readable in backup documents,
  // but only in-library preferences determine the current view.
  const pageSize=layout.pageSize??defaults.pageSize
  switch(suffix){
    case 'library-preferences':return JSON.stringify({query:lib.query??'',categories:lib.categories??[],sort:lib.sort??defaults.sort})
    case 'library-row-height':return JSON.stringify(layout.textSize??defaults.textSize)
    case 'library-scroll':return JSON.stringify(lib.scroll??0)
    case 'library-pagination':return JSON.stringify({page:lib.page??1,pageSize})
    case 'library-page-size':return JSON.stringify(pageSize)
    case 'active-tab':return lib.activeTab??'library'
    case 'practice-settings':{
      const recall=p.recall??pd.recall
      return JSON.stringify({format:p.format??pd.format,directions:recall==='mixed'?DIRECTIONS:recall==='english'?['english-recall']:['japanese-recall'],sort:'default',shuffle:false,alwaysShowReading:p.alwaysShowReading??pd.alwaysShowReading})
    }
  }
}

type StorageReader=Pick<Storage,'getItem'>
/** Read only the allowlisted legacy keys. Preserve session pagination's older
 * page-size fallback and expansion v1 root merging. No keys are deleted. */
export function collectLegacyPreferences(local?:StorageReader,session?:StorageReader):ViewLayers{
  const get=(storage:StorageReader|undefined,key:string)=>storage?.getItem(key)??null
  let layers=emptyViewLayers()
  for(const module of STUDY_MODULES){
    const paginationKey=moduleKey(module,'library-pagination')
    const pagination=get(session,paginationKey)
    const oldSize=normalizeLibraryPagination(parse(pagination)).pageSize
    if(pagination!==null){
      layers=applyPreference(layers,paginationKey,pagination)
      layers=applyPreference(layers,moduleKey(module,'library-page-size'),JSON.stringify(oldSize))
    }
    for(const suffix of STORAGE_KEYS){
      if(suffix==='library-pagination')continue
      const key=moduleKey(module,suffix)
      let raw=get(preferenceStorageKind(key)==='session'?session:local,key)
      if(raw!==null&&suffix==='library-page-size')raw=JSON.stringify(normalizeLibraryPageSize(parse(raw),oldSize))
      if(raw!==null)layers=applyPreference(layers,key,raw)
    }
  }
  const pane=get(local,FOLDER_PANE_KEY)
  if(pane!==null)layers=applyPreference(layers,FOLDER_PANE_KEY,pane)
  const current=get(local,EXPANSION_KEY)
  if(current!==null)layers=applyPreference(layers,EXPANSION_KEY,current)
  else{
    const old=ids(parse(get(local,LEGACY_EXPANSION_KEY)))
    if(old)layers=applyPreference(layers,EXPANSION_KEY,JSON.stringify([...ROOT_FOLDER_IDS,...old]))
  }
  return layers
}
