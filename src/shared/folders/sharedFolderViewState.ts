import { createFolderSelectionStore } from './folderSelectionStore'
import { createFolderExpansionStorage, createSessionFolderExpansionStorage } from './useFolderExpansion'
import { ROOT_FOLDER_IDS } from './types'
import { preferenceStorage } from '../settings/integration/preferenceBridge'
import { SELECTION_KEY } from '../settings/integration/preferenceMapping'

/** One checked-folder state for the shared hierarchy, including route changes. */
export const sharedFolderSelection = createFolderSelectionStore({
  load:()=>JSON.parse(preferenceStorage.getItem(SELECTION_KEY)??'null'),
  save: snapshot=>preferenceStorage.setItem(SELECTION_KEY,JSON.stringify(snapshot)),
})

// Retain the existing Vocabulary expansion preference and its legacy migration.
export const sharedFolderExpansionPreference = createFolderExpansionStorage({
  key: 'japanese-study-folder-expansion-v2',
  legacyKey: 'japanese-study-folder-expansion-v1',
  defaultIds: ROOT_FOLDER_IDS,
  ignoredIds: ['main'],
  storage: preferenceStorage
})

export const sharedFolderExpansion = createSessionFolderExpansionStorage(sharedFolderExpansionPreference)
