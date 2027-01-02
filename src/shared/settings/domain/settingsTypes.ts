import type { LibrarySort } from '../../library/view'
import type { StudyFormat } from '../../study/types/study'
import type { StudyPageTab } from '../../navigation/studyPageTabConfig'

export const SETTINGS_SCHEMA_VERSION = 1 as const
export const STUDY_MODULES = ['vocabulary', 'grammar', 'kanji'] as const
export type StudyModule = typeof STUDY_MODULES[number]
export type PerModule<T> = { [M in StudyModule]: T }
export const LIBRARY_SORT_FIELDS = {
  vocabulary: ['japanese','meaning','partOfSpeech','folders','createdAt','nextReview','interval','flagged'],
  grammar: ['grammar','meaning','formation','jlpt','createdAt','position','nextReview','interval','folders'],
  kanji: ['grade','meaning','onyomi','kunyomi','jlpt','createdAt','position','nextReview','interval','folders'],
} as const
export type ModuleSortField<M extends StudyModule> = typeof LIBRARY_SORT_FIELDS[M][number]
export type Theme = 'light' | 'dark' | 'system'
export type ReducedMotion = 'system' | 'enabled' | 'disabled'
export type RecallDirection = 'japanese' | 'english' | 'mixed'

export interface AppearanceSettings {
  theme: Theme
  interfaceScale: number
  flashcardScale: number
  sidebarWidth: number
  folderWidth: number
  reducedMotion: ReducedMotion
  flipAnimation: boolean
  navigationAnimation: boolean
  interfaceAnimation: boolean
}

export interface LibraryDefaults<M extends StudyModule> {
  sort: LibrarySort<ModuleSortField<M>>
  textSize: number
  pageSize: number
  showExpandedDetails: boolean
}
export type ModuleLibraryDefaults = {
  vocabulary: LibraryDefaults<'vocabulary'> & { showFurigana: boolean }
  grammar: LibraryDefaults<'grammar'> & { showFurigana: boolean }
  kanji: LibraryDefaults<'kanji'>
}
export interface LibraryMemorySettings {
  sortingAndFilters: boolean
  scrollPosition: boolean
  entriesPerPage: boolean
  folders: boolean
  activeTab: boolean
  textSize: boolean
}
export interface PracticeDefaults {
  format: StudyFormat
  recall: RecallDirection
  autoShuffle: boolean
  alwaysShowReading: boolean
  showExpandedDetails: boolean
  rememberFormat: boolean
  rememberRecall: boolean
}
export interface KanjiReferenceSettings {
  playbackSpeed: 1 | 2
  showStrokeNumbers: boolean
  autoplay: boolean
  showComponents: boolean
}
export interface StudyGoals {
  /** Null disables the goal. Distinct cards rated in Review, not time spent. */
  dailyCards: number | null
  /** Number of days meeting the daily goal; null disables this goal. */
  weeklyDays: number | null
}
export const DEFAULT_PRESET_ID = 'default-sm2' as const
export interface StudyDaySettings {
  resetMinutesAfterMidnight: number
}

/** User defaults only. Module daily limits remain authoritative in the study repository. */
export interface UserSettings {
  appearance: AppearanceSettings
  /** Reserved v1 backup compatibility fields. Library layout and sort are managed in the library. */
  library: ModuleLibraryDefaults
  /** Legacy v1 field retained for backup compatibility; live views always remember preferences. */
  libraryMemory: LibraryMemorySettings
  practice: PerModule<PracticeDefaults>
  kanjiReference: KanjiReferenceSettings
  goals: StudyGoals
  studyDay: StudyDaySettings
  /** Only the approved built-in preset is supported until S.4D. */
  schedulingPreset: PerModule<typeof DEFAULT_PRESET_ID>
}

/** Only display and device-local layout fields may override user configuration. */
export type DeviceAppearance = Partial<Pick<AppearanceSettings,
  'theme' | 'interfaceScale' | 'flashcardScale' | 'sidebarWidth' | 'folderWidth' | 'reducedMotion'>>
export interface DeviceLibrary {
  textSize?: number
  pageSize?: number
}
export interface DeviceSettings {
  appearance: DeviceAppearance
  library: PerModule<DeviceLibrary>
}

/** Remembered/current view state is not account configuration or review history.
 * Filters are validated against the shared module taxonomy. */
export type LibraryViewState<M extends StudyModule> = {
  query?: string
  categories?: string[]
  sort?: LibrarySort<ModuleSortField<M>>
  scroll?: number
  page?: number
  activeTab?: StudyPageTab
}
export type PracticeViewState = Partial<Pick<PracticeDefaults,'format'|'recall'|'alwaysShowReading'>>
export interface SessionSettings {
  library: { [M in StudyModule]: LibraryViewState<M> }
  practice: PerModule<PracticeViewState>
  folders: { selectedIds?: string[] | null; expandedIds?: string[]; navigatedFolder?: string | null; flaggedOnly?: boolean }
}
export interface SettingsDocument<T> {
  readonly version: typeof SETTINGS_SCHEMA_VERSION
  readonly userId: string
  readonly value: T
}
