import { getEntriesInFolders, getMembershipFolderIds } from '../../../../shared/folders/membership'
import { createFolderStorage, normalizeFolderData } from '../../../../shared/folders/storage'
import { CUSTOM_CONTENT_FOLDER_ID, ROOT_FOLDER_IDS } from '../../../../shared/folders/types'
import type { FolderData, EntryFolderMembership } from '../../../../shared/folders/types'
import { createFolderExpansionStorage, createSessionFolderExpansionStorage } from '../../../../shared/folders/useFolderExpansion'
import { vocabularyExpansionStorage } from '../storage/folderExpansionStorage'
import { loadFolders, saveFolders } from '../storage/folderStorage'

export function runSharedFolderStorageTests() {
  let passed = 0
  let failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else {
      failed++
      console.error(label)
    }
  }

  const values = new Map<string, string>()
  const backend = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) }
  }
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: backend })
  try {
    const folderKey = 'japanese-study-folders-v1'
    const currentExpansionKey = 'japanese-study-folder-expansion-v2'
    const legacyExpansionKey = 'japanese-study-folder-expansion-v1'
    const legacyFolder = { id: 'custom-id', name: 'Vocabulary notes', parentId: 'main', createdAt: 12, updatedAt: 24 }
    const legacyVocabulary = JSON.stringify({
      version: 2,
      folders: [legacyFolder],
      memberships: [{ folderId: legacyFolder.id, wordId: 'word-id' }]
    })
    values.set(folderKey, legacyVocabulary)
    const loadedVocabulary = loadFolders()
    check('Vocabulary loads and normalizes the legacy folder key',
      loadedVocabulary.version === 3 && loadedVocabulary.folders[0]?.parentId === CUSTOM_CONTENT_FOLDER_ID)
    check('Vocabulary loads existing IDs, names, and timestamps',
      JSON.stringify(loadedVocabulary.folders[0]) === JSON.stringify({ ...legacyFolder, parentId: CUSTOM_CONTENT_FOLDER_ID }))
    check('Vocabulary load leaves legacy storage untouched', values.get(folderKey) === legacyVocabulary)
    saveFolders(loadedVocabulary)
    check('Vocabulary saves version 3 back to the same key', values.get(folderKey) === JSON.stringify(loadedVocabulary))
    check('Vocabulary still persists wordId memberships', JSON.stringify(loadedVocabulary.memberships) ===
      JSON.stringify([{ folderId: legacyFolder.id, wordId: 'word-id' }]))

    function createStudyFolders(key: string) {
      return createFolderStorage({
        key,
        version: 1,
        storage: backend,
        migrate: (data: FolderData) => normalizeFolderData(data, { version: 1, getEntryId: row => row.entryId })
      })
    }

    const grammar = createStudyFolders('test-grammar-folders')
    const kanji = createStudyFolders('test-kanji-folders')
    const sharedData: FolderData = {
      version: 1,
      folders: [{ ...legacyFolder, parentId: CUSTOM_CONTENT_FOLDER_ID }],
      memberships: [{ folderId: legacyFolder.id, entryId: 'shared-entry-id' }]
    }
    const vocabularyAfterSave = values.get(folderKey)
    grammar.save(sharedData)
    check('Grammar saves and loads generic entry memberships', JSON.stringify(grammar.load()) === JSON.stringify(sharedData))
    check('Kanji starts empty even after a Grammar save', kanji.load().folders.length === 0)
    kanji.save({ ...sharedData, folders: [{ ...sharedData.folders[0], name: 'Kanji notes' }], memberships: [] })
    check('Folder stores isolate equal folder IDs', grammar.load().folders[0].name !== kanji.load().folders[0].name)
    check('Folder stores isolate memberships', grammar.load().memberships.length === 1 && kanji.load().memberships.length === 0)
    check('Grammar and Kanji saves leave the Vocabulary folder key untouched', values.get(folderKey) === vocabularyAfterSave)

    const memberships: EntryFolderMembership[] = [
      ...sharedData.memberships,
      ...sharedData.memberships,
      { folderId: 'missing', entryId: 'shared-entry-id' },
      { folderId: legacyFolder.id, entryId: 'another-entry' }
    ]
    const getFolderIds = (id: string) => getMembershipFolderIds(
      id, memberships, row => row.entryId, folderId => folderId === legacyFolder.id
    )
    check('Membership lookup deduplicates valid locations', getFolderIds('shared-entry-id').join() === legacyFolder.id)
    check('Entry filtering keeps the input order and skips unassigned entries', getEntriesInFolders(
      ['another-entry', 'unassigned', 'shared-entry-id'],
      new Set([legacyFolder.id]),
      getFolderIds
    ).join() === 'another-entry,shared-entry-id')

    values.set(legacyExpansionKey, JSON.stringify(['main', legacyFolder.id, legacyFolder.id, null]))
    check('Vocabulary restores legacy expansion and defaults', vocabularyExpansionStorage.load().join() ===
      [...ROOT_FOLDER_IDS, legacyFolder.id].join())
    check('Reading legacy expansion does not create the current key', !values.has(currentExpansionKey))
    const originalLegacyExpansion = values.get(legacyExpansionKey)
    vocabularyExpansionStorage.save([])
    check('Vocabulary saves to the current expansion key', values.get(currentExpansionKey) === '[]')
    check('Current collapsed state takes precedence over legacy expansion', vocabularyExpansionStorage.load().length === 0)
    check('Vocabulary expansion leaves the legacy key intact', values.get(legacyExpansionKey) === originalLegacyExpansion)
    const grammarExpansion = createFolderExpansionStorage({ key: 'test-grammar-expansion', defaultIds: ROOT_FOLDER_IDS, storage: backend })
    const kanjiExpansion = createFolderExpansionStorage({ key: 'test-kanji-expansion', defaultIds: ROOT_FOLDER_IDS, storage: backend })
    grammarExpansion.save([legacyFolder.id])
    check('Library expansion storage is independent', grammarExpansion.load().join() === legacyFolder.id &&
      kanjiExpansion.load().join() === ROOT_FOLDER_IDS.join() && vocabularyExpansionStorage.load().length === 0)
    const session = createSessionFolderExpansionStorage(vocabularyExpansionStorage)
    check('Shared tab expansion starts with the existing Library preference, including collapsed-all', session.load().length === 0)
    session.save([legacyFolder.id])
    check('A remounted tab reads the most recent shared expansion and saves to the existing key',
      session.load().join() === legacyFolder.id && values.get(currentExpansionKey) === JSON.stringify([legacyFolder.id]))
    session.load().push('external-mutation')
    check('The expansion snapshot cannot be mutated by a consumer', session.load().join() === legacyFolder.id)
    session.save([])
    check('Collapse all persists across tab remounts and fresh sessions',
      session.load().length === 0 && createSessionFolderExpansionStorage(vocabularyExpansionStorage).load().length === 0)
    const blocked = createSessionFolderExpansionStorage({ load: () => [...ROOT_FOLDER_IDS], save: () => { throw new Error('Quota') } })
    try { blocked.save([legacyFolder.id]) } catch { /* useFolderExpansion catches persistent save failures */ }
    check('Expansion survives tab remount even if preference persistence fails', blocked.load().join() === legacyFolder.id)
    values.set(currentExpansionKey, '{invalid')
    check('Invalid current expansion falls back to the original roots', vocabularyExpansionStorage.load().join() === ROOT_FOLDER_IDS.join())
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
  return { passed, failed }
}
