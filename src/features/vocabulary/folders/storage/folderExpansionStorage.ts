import { createFolderExpansionStorage } from '../../../../shared/folders/useFolderExpansion'
import { ROOT_FOLDER_IDS } from '../../../../shared/folders/types'
import { LEGACY_VOCABULARY_ROOT_ID } from '../types/folder'

export const vocabularyExpansionStorage = createFolderExpansionStorage({
  key: 'japanese-study-folder-expansion-v2',
  legacyKey: 'japanese-study-folder-expansion-v1',
  defaultIds: ROOT_FOLDER_IDS,
  ignoredIds: [LEGACY_VOCABULARY_ROOT_ID]
})
