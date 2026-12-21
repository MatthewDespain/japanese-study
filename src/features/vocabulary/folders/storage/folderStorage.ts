import { assertLegacyVocabularyWritable } from '../../storage/live/authorityKey'
import { createFolderStorage, normalizeFolderData } from '../../../../shared/folders/storage'
import { LEGACY_VOCABULARY_ROOT_ID } from '../types/folder'
import type { FolderData } from '../types/folder'

export const VOCABULARY_FOLDER_STORAGE_KEY = 'japanese-study-folders-v1'
const STORAGE_VERSION = 3

export function migrateFolderData(data: FolderData): FolderData {
  return normalizeFolderData(data, {
    version: STORAGE_VERSION,
    legacyVersions: [1, 2],
    legacyRootId: LEGACY_VOCABULARY_ROOT_ID,
    getEntryId: membership => membership.wordId
  })
}

export const vocabularyFolderStorage = createFolderStorage({
  key: VOCABULARY_FOLDER_STORAGE_KEY,
  beforeWrite: assertLegacyVocabularyWritable,
  version: STORAGE_VERSION,
  migrate: migrateFolderData
})

export const {
  createEmpty: createEmptyFolderData,
  load: loadFolders,
  save: saveFolders
} = vocabularyFolderStorage
