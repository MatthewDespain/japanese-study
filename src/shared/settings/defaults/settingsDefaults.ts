import { DEFAULT_LIBRARY_ROW_HEIGHT } from '../../library/rowDensity'
import { DEFAULT_SM2_CONFIG } from '../../study/scheduling/configuration'
import { DEFAULT_PRESET_ID } from '../domain/settingsTypes'
import type { LibraryDefaults, PracticeDefaults, StudyModule, UserSettings } from '../domain/settingsTypes'

export const DEFAULT_SIDEBAR_WIDTH = 220
export const DEFAULT_FOLDER_PANE_WIDTH = 280
export const DEFAULT_PAGE_SIZE = 50
export const DEFAULT_SCHEDULING_PRESET = Object.freeze({
  id: DEFAULT_PRESET_ID,
  name: 'Default SM-2',
  schedulerId: 'sm2',
  schedulerVersion: 1,
  configurationVersion: 1,
  configuration: DEFAULT_SM2_CONFIG,
} as const)

export function createLibraryDefaults<M extends StudyModule>(): LibraryDefaults<M> {
  return { sort: { field: 'createdAt', direction: 'desc' }, textSize: DEFAULT_LIBRARY_ROW_HEIGHT,
    pageSize: DEFAULT_PAGE_SIZE, showExpandedDetails: false }
}
function practiceDefaults(): PracticeDefaults {
  return { format: 'flashcards', recall: 'japanese', autoShuffle: false, alwaysShowReading: false,
    showExpandedDetails: false, rememberFormat: true, rememberRecall: true }
}

/** Fresh defaults: callers cannot mutate another profile or a built-in preset. */
export function createDefaultSettings(): UserSettings {
  return {
    appearance: { theme: 'light', interfaceScale: 100, flashcardScale: 100,
      sidebarWidth: DEFAULT_SIDEBAR_WIDTH, folderWidth: DEFAULT_FOLDER_PANE_WIDTH,
      reducedMotion: 'system', flipAnimation: true, navigationAnimation: true, interfaceAnimation: true },
    library: { vocabulary: {...createLibraryDefaults<'vocabulary'>(), showFurigana: false},
      grammar: {...createLibraryDefaults<'grammar'>(), showFurigana: false}, kanji: createLibraryDefaults<'kanji'>() },
    libraryMemory: { sortingAndFilters: true, scrollPosition: true, entriesPerPage: true,
      folders: true, activeTab: true, textSize: true },
    practice: { vocabulary: practiceDefaults(), grammar: practiceDefaults(), kanji: practiceDefaults() },
    kanjiReference: { playbackSpeed: 1, showStrokeNumbers: true, autoplay: true, showComponents: true },
    goals: { dailyCards: null, weeklyDays: null },
    studyDay: { resetMinutesAfterMidnight: 0 },
    schedulingPreset: { vocabulary: DEFAULT_PRESET_ID, grammar: DEFAULT_PRESET_ID, kanji: DEFAULT_PRESET_ID },
  }
}
