import { createFolderSelectionStore } from './folderSelectionStore'
import { createFolderExpansionStorage, createSessionFolderExpansionStorage } from './useFolderExpansion'
import { ROOT_FOLDER_IDS } from './types'

/** One checked-folder state for the shared hierarchy, including route changes. */
export const sharedFolderSelection = createFolderSelectionStore()

// Retain the existing Vocabulary expansion preference and its legacy migration.
export const sharedFolderExpansionPreference = createFolderExpansionStorage({
  key: 'japanese-study-folder-expansion-v2',
  legacyKey: 'japanese-study-folder-expansion-v1',
  defaultIds: ROOT_FOLDER_IDS,
  ignoredIds: ['main']
})

export const sharedFolderExpansion = createSessionFolderExpansionStorage(sharedFolderExpansionPreference)
