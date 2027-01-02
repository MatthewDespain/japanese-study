import { preferenceStorage } from '../settings/integration/preferenceBridge'
import { createLibraryPreferenceStore } from './libraryPreferences'

export type LibraryModule = 'vocabulary' | 'grammar' | 'kanji'
export const viewportPreferenceStore = createLibraryPreferenceStore()
export const viewportPreferenceKey = (module: LibraryModule, setting: 'row-height' | 'scroll' | 'pagination' | 'page-size') =>
  'japanese-study-' + module + '-library-' + setting + '-v1'

export function libraryViewStorage(): Pick<Storage,'getItem'|'setItem'> {
  return preferenceStorage
}

export * from './libraryViewportValues'
