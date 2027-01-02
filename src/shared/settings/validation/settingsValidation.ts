import { normalizeLibraryRowHeight } from '../../library/libraryViewportValues'
import { PARTS_OF_SPEECH, recognizePartOfSpeech } from '../../data/partsOfSpeech'
import { JLPT_LEVELS } from '../../data/jlptLevels'
import { STUDY_PAGE_TABS } from '../../navigation/studyPageTabConfig'
import { validateDailyLimits } from '../../study/scheduling/eligibility/dailyLimits'
import type { DailyStudyLimits } from '../../study/scheduling/configuration'
import { createDefaultSettings } from '../defaults/settingsDefaults'
import { DEFAULT_PRESET_ID, LIBRARY_SORT_FIELDS, SETTINGS_SCHEMA_VERSION } from '../domain/settingsTypes'
import type { AppearanceSettings, DeviceAppearance, DeviceLibrary, DeviceSettings, LibraryDefaults,
  LibraryMemorySettings, LibraryViewState, ModuleSortField, PracticeDefaults, PracticeViewState,
  SessionSettings, SettingsDocument, StudyModule, UserSettings } from '../domain/settingsTypes'
import { bool, enumValue, integer, isIdentifier, isPlainRecord, nullablePositive, record } from './valueValidation'

export const SETTINGS_RANGES = {
  interfaceScale: [80,130], flashcardScale: [75,150], sidebarWidth: [160,280],
  folderWidth: [180,520], pageSize: [1,1000], textSize: [20,80], resetMinutes: [0,1439],
} as const
const themes = ['light','dark','system'] as const
const motion = ['system','enabled','disabled'] as const
const formats = ['flashcards','mcq','typed'] as const
const recalls = ['japanese','english','mixed'] as const
const sortDirections = ['asc','desc'] as const

function optionalInteger(value: unknown, [min,max]: readonly [number,number]): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max ? value : undefined
}
function optionalEnum<T extends string|number>(value:unknown, values:readonly T[]):T|undefined { return values.find(x=>x===value) }
function optionalBoolean(value: unknown): boolean | undefined { return typeof value === 'boolean' ? value : undefined }
function normalizeDeviceAppearance(value:unknown): DeviceAppearance {
  const r=record(value)
  // Explicit allowlist: no animation, goal, scheduler or study-state overrides.
  return {
    theme: optionalEnum(r.theme,themes),
    interfaceScale: optionalInteger(r.interfaceScale,SETTINGS_RANGES.interfaceScale),
    flashcardScale: optionalInteger(r.flashcardScale,SETTINGS_RANGES.flashcardScale),
    sidebarWidth: optionalInteger(r.sidebarWidth,SETTINGS_RANGES.sidebarWidth),
    folderWidth: optionalInteger(r.folderWidth,SETTINGS_RANGES.folderWidth),
    reducedMotion: optionalEnum(r.reducedMotion,motion),
  }
}
function normalizeAppearance(value:unknown,d:AppearanceSettings):AppearanceSettings {
  const r=record(value)
  const display=normalizeDeviceAppearance(r)
  return {theme:display.theme??d.theme,interfaceScale:display.interfaceScale??d.interfaceScale,
    flashcardScale:display.flashcardScale??d.flashcardScale,sidebarWidth:display.sidebarWidth??d.sidebarWidth,
    folderWidth:display.folderWidth??d.folderWidth,reducedMotion:display.reducedMotion??d.reducedMotion,
    flipAnimation:bool(r.flipAnimation,d.flipAnimation),navigationAnimation:bool(r.navigationAnimation,d.navigationAnimation),
    interfaceAnimation:bool(r.interfaceAnimation,d.interfaceAnimation)}
}
function optionalTextSize(value:unknown) {
  const size=optionalInteger(value,SETTINGS_RANGES.textSize)
  return size===undefined ? undefined : normalizeLibraryRowHeight(size)
}
function normalizeSort<M extends StudyModule>(module:M,value:unknown) {
  const r=record(value)
  const field=optionalEnum(r.field,LIBRARY_SORT_FIELDS[module] as readonly ModuleSortField<M>[])
  const direction=optionalEnum(r.direction,sortDirections)
  return field && direction ? {field,direction} : undefined
}
function normalizeLibrary<M extends StudyModule>(module:M,value:unknown,d:LibraryDefaults<M>):LibraryDefaults<M> {
  const r=record(value)
  return {sort:normalizeSort(module,r.sort)??{...d.sort},textSize:optionalTextSize(r.textSize)??d.textSize,
    pageSize:optionalInteger(r.pageSize,SETTINGS_RANGES.pageSize)??d.pageSize,
    showExpandedDetails:bool(r.showExpandedDetails,d.showExpandedDetails)}
}
function normalizePractice(value:unknown,d:PracticeDefaults):PracticeDefaults {
  const r=record(value)
  return {format:enumValue(r.format,formats,d.format),recall:enumValue(r.recall,recalls,d.recall),
    autoShuffle:bool(r.autoShuffle,d.autoShuffle),alwaysShowReading:bool(r.alwaysShowReading,d.alwaysShowReading),
    showExpandedDetails:bool(r.showExpandedDetails,d.showExpandedDetails),
    rememberFormat:bool(r.rememberFormat,d.rememberFormat),rememberRecall:bool(r.rememberRecall,d.rememberRecall)}
}
function normalizeMemory(value:unknown,d:LibraryMemorySettings):LibraryMemorySettings {
  const r=record(value)
  return {sortingAndFilters:bool(r.sortingAndFilters,d.sortingAndFilters),scrollPosition:bool(r.scrollPosition,d.scrollPosition),
    entriesPerPage:bool(r.entriesPerPage,d.entriesPerPage),folders:bool(r.folders,d.folders),
    activeTab:bool(r.activeTab,d.activeTab),textSize:bool(r.textSize,d.textSize)}
}
/** Tolerant normalization of known v1 preference values only. The document decoder
 * must reject unknown versions before callers consider persisting this output. */
export function normalizeUserSettings(value:unknown):UserSettings {
  const r=record(value),d=createDefaultSettings()
  const lib=record(r.library),p=record(r.practice),k=record(r.kanjiReference)
  const goals=record(r.goals),day=record(r.studyDay)
  const dailyCards=nullablePositive(goals.dailyCards)
  return {
    appearance:normalizeAppearance(r.appearance,d.appearance),
    library:{
      vocabulary:{...normalizeLibrary('vocabulary',lib.vocabulary,d.library.vocabulary),showFurigana:bool(record(lib.vocabulary).showFurigana,false)},
      grammar:{...normalizeLibrary('grammar',lib.grammar,d.library.grammar),showFurigana:bool(record(lib.grammar).showFurigana,false)},
      kanji:normalizeLibrary('kanji',lib.kanji,d.library.kanji),
    },
    libraryMemory:normalizeMemory(r.libraryMemory,d.libraryMemory),
    practice:{vocabulary:normalizePractice(p.vocabulary,d.practice.vocabulary),grammar:normalizePractice(p.grammar,d.practice.grammar),
      kanji:normalizePractice(p.kanji,d.practice.kanji)},
    kanjiReference:{playbackSpeed:enumValue(k.playbackSpeed,[1,2],1),showStrokeNumbers:bool(k.showStrokeNumbers,true),
      autoplay:bool(k.autoplay,true),showComponents:bool(k.showComponents,true)},
    goals:{dailyCards,weeklyDays:dailyCards===null?null:nullablePositive(goals.weeklyDays,7)},
    studyDay:{resetMinutesAfterMidnight:integer(day.resetMinutesAfterMidnight,0,1439,0)},
    // No custom preset may become active until validated configuration support exists.
    schedulingPreset:{vocabulary:DEFAULT_PRESET_ID,grammar:DEFAULT_PRESET_ID,kanji:DEFAULT_PRESET_ID},
  }
}

function normalizeDeviceLibrary(value:unknown):DeviceLibrary {
  const r=record(value)
  return {textSize:optionalTextSize(r.textSize),pageSize:optionalInteger(r.pageSize,SETTINGS_RANGES.pageSize)}
}
export function normalizeDeviceSettings(value:unknown):DeviceSettings {
  const r=record(value),lib=record(r.library)
  return {appearance:normalizeDeviceAppearance(r.appearance),
    library:{vocabulary:normalizeDeviceLibrary(lib.vocabulary),grammar:normalizeDeviceLibrary(lib.grammar),kanji:normalizeDeviceLibrary(lib.kanji)}}
}
function normalizeLibrarySession<M extends StudyModule>(module:M,value:unknown):LibraryViewState<M> {
  const r=record(value)
  const choices:readonly string[]=module==='vocabulary'?PARTS_OF_SPEECH:[...JLPT_LEVELS,'unspecified']
  const selected=Array.isArray(r.categories)?r.categories.map(value=>module==='vocabulary'&&typeof value==='string'?recognizePartOfSpeech(value):value):undefined
  return {query:typeof r.query==='string'?r.query:undefined,categories:selected?choices.filter(value=>selected.includes(value)):undefined,
    sort:normalizeSort(module,r.sort),scroll:typeof r.scroll==='number'&&Number.isFinite(r.scroll)&&r.scroll>=0?r.scroll:undefined,
    page:optionalInteger(r.page,[1,Number.MAX_SAFE_INTEGER]),activeTab:optionalEnum(r.activeTab,STUDY_PAGE_TABS)}
}
function normalizePracticeSession(value:unknown):PracticeViewState {
  const r=record(value)
  return {format:optionalEnum(r.format,formats),recall:optionalEnum(r.recall,recalls),alwaysShowReading:optionalBoolean(r.alwaysShowReading)}
}
function folderIds(value:unknown):string[]|undefined {
  return Array.isArray(value) ? [...new Set(value.filter(isIdentifier))] : undefined
}
export function normalizeSessionSettings(value:unknown):SessionSettings {
  const r=record(value),lib=record(r.library),p=record(r.practice),f=record(r.folders)
  return {
    library:{vocabulary:normalizeLibrarySession('vocabulary',lib.vocabulary),grammar:normalizeLibrarySession('grammar',lib.grammar),
      kanji:normalizeLibrarySession('kanji',lib.kanji)},
    practice:{vocabulary:normalizePracticeSession(p.vocabulary),grammar:normalizePracticeSession(p.grammar),kanji:normalizePracticeSession(p.kanji)},
    folders:{selectedIds:f.selectedIds===null?null:folderIds(f.selectedIds),expandedIds:folderIds(f.expandedIds),navigatedFolder:f.navigatedFolder===null?null:isIdentifier(f.navigatedFolder)?f.navigatedFolder:undefined,flaggedOnly:optionalBoolean(f.flaggedOnly)},
  }
}
/** Validate the envelope before normalization; a foreign or future record is never
 * treated as an empty local preference that can be overwritten. */
export function decodeSettingsDocument<T>(value:unknown,expectedUserId:string,normalize:(raw:unknown)=>T):SettingsDocument<T> {
  const r=record(value)
  if (!isIdentifier(expectedUserId)||r.version!==SETTINGS_SCHEMA_VERSION||r.userId!==expectedUserId||
    !Object.hasOwn(r,'value')||!isPlainRecord(r.value))
    throw new Error('Invalid settings document, unsupported version or owner.')
  return {version:SETTINGS_SCHEMA_VERSION,userId:expectedUserId,value:normalize(r.value)}
}
/** Daily limits are authoritative study records, not user/device override preferences. */
export function parseDailyStudyLimits(value:unknown):DailyStudyLimits {
  const r=record(value)
  if (Object.keys(r).sort().join()!=='newCards,reviewCards' ||
    (r.newCards!==null && typeof r.newCards!=='number') || (r.reviewCards!==null && typeof r.reviewCards!=='number'))
    throw new Error('Invalid daily study limits.')
  const limits={newCards:r.newCards as number|null,reviewCards:r.reviewCards as number|null}
  validateDailyLimits(limits)
  return limits
}
