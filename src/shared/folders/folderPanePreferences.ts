import { useSyncExternalStore } from 'react'
import { preferenceStorage } from '../settings/integration/preferenceBridge'

export const DEFAULT_FOLDER_WIDTH = 280
export const MIN_FOLDER_WIDTH = 180
export const MAX_FOLDER_WIDTH = 520
export const FOLDER_PANE_PREFERENCES_KEY = 'japanese-study-folder-pane-preferences-v1'

type Preferences = { width: number; flaggedOnly: boolean }
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>

function normalizeWidth(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(MAX_FOLDER_WIDTH, Math.max(MIN_FOLDER_WIDTH, Math.round(value)))
    : DEFAULT_FOLDER_WIDTH
}

/** Browser UI state, independent of repositories and individual module filters. */
export function createFolderPanePreferenceStore(storage?: StorageAccess) {
  let width = DEFAULT_FOLDER_WIDTH
  let flaggedOnly = false
  function hydrate() {
    let raw: Partial<Preferences> | null = null
    try { raw = JSON.parse(storage?.getItem(FOLDER_PANE_PREFERENCES_KEY) ?? 'null') } catch { /* Defaults. */ }
    width = normalizeWidth(raw?.width)
    flaggedOnly = raw?.flaggedOnly === true
    notify()
  }
  const listeners = new Set<() => void>()
  function notify() { listeners.forEach(listener => listener()) }
  function persist() {
    try { storage?.setItem(FOLDER_PANE_PREFERENCES_KEY, JSON.stringify({ width, flaggedOnly })) } catch { /* Retain session state. */ }
  }
  hydrate()
  return {
    hydrate,
    getWidth: () => width,
    getFlaggedOnly: () => flaggedOnly,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    setWidth(next: number, save = true) {
      const normalized = normalizeWidth(next)
      if (width !== normalized) { width = normalized; notify() }
      if (save) persist()
    },
    setFlaggedOnly(next: boolean) {
      if (next === flaggedOnly) return
      flaggedOnly = next; persist(); notify()
    },
    persist,
  }
}

export const folderPanePreferences = createFolderPanePreferenceStore(preferenceStorage)
export function useFolderPaneWidth() {
  return useSyncExternalStore(folderPanePreferences.subscribe, folderPanePreferences.getWidth, () => DEFAULT_FOLDER_WIDTH)
}
export function useFlaggedOnly() {
  return useSyncExternalStore(folderPanePreferences.subscribe, folderPanePreferences.getFlaggedOnly, () => false)
}
