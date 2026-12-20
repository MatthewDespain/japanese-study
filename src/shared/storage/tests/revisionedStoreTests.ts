import { createFolderStorage, normalizeFolderData } from '../../folders/storage'
import type { FolderData } from '../../folders/types'
import { createRevisionedStore, StorageConflictError } from '../revisionedStore'

export function runRevisionedStoreTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(label) }
  }
  function throws(action: () => unknown, predicate: (error: unknown) => boolean = () => true) {
    try { action(); return false } catch (error) { return predicate(error) }
  }
  const values = new Map<string, string>()
  let reads = 0, writes = 0, failWrites = false
  const storage = {
    getItem(key: string) { reads++; return values.get(key) ?? null },
    setItem(key: string, raw: string) {
      if (failWrites) throw new Error('Quota exceeded')
      writes++; values.set(key, raw)
    }
  }
  const makeStore = (key: string) => createRevisionedStore({
    key, createEmpty: () => ({ version: 2, entries: [] as string[] }),
    decode: raw => ({ ...JSON.parse(raw) as { version: number; entries: string[] }, version: 2 }),
    getStorage: () => storage, conflictMessage: 'Feature data changed.'
  })
  const vocabulary = makeStore('vocabulary'), grammar = makeStore('grammar'), kanji = makeStore('kanji')
  check('Factory does not read browser storage', reads === 0 && writes === 0)
  const initial = vocabulary.loadSnapshot()
  check('Missing key yields empty snapshot and null revision', initial.revision === null && initial.data.entries.length === 0)
  check('Load uses one read and no write', reads === 1 && writes === 0)
  const legacy = '{ "version": 1, "entries": ["legacy"] }'
  values.set('vocabulary', legacy)
  const loaded = vocabulary.loadSnapshot()
  check('Migration preserves exact original revision', loaded.revision === legacy && loaded.data.version === 2)
  check('Migration never writes to storage on load', values.get('vocabulary') === legacy && writes === 0)
  const next = { version: 2, entries: ['updated'] }
  const revision = vocabulary.commit(next, loaded.revision)
  check('Commit returns exact bytes written', revision === JSON.stringify(next) && vocabulary.readRevision() === revision)
  check('Commit reloads the updated data', vocabulary.loadSnapshot().data.entries[0] === 'updated')
  check('Stale revision rejects with typed error and feature message', throws(() => vocabulary.commit(next, legacy), e => e instanceof StorageConflictError && e.message === 'Feature data changed.'))
  check('Rejected commit leaves previous data untouched', values.get('vocabulary') === revision && writes === 1)
  check('Feature keys start independently', grammar.loadSnapshot().revision === null && kanji.loadSnapshot().revision === null)
  grammar.commit({ version: 2, entries: ['grammar'] }, null)
  kanji.save({ version: 2, entries: ['kanji'] })
  check('Independent feature writes preserve original store', vocabulary.readRevision() === revision && grammar.loadSnapshot().data.entries[0] === 'grammar' && kanji.loadSnapshot().data.entries[0] === 'kanji')
  check('Null revision cannot overwrite existing key', throws(() => grammar.commit(next, null), e => e instanceof StorageConflictError))
  failWrites = true
  check('Failed write propagates without returning a revision', throws(() => vocabulary.commit(next, revision), e => e instanceof Error && e.message === 'Quota exceeded'))
  check('Failed write preserves previous raw revision', vocabulary.readRevision() === revision)
  failWrites = false
  values.set('broken', '{bad')
  const broken = makeStore('broken')
  check('Malformed JSON fails closed without rewriting bytes', throws(() => broken.loadSnapshot()) && values.get('broken') === '{bad')
  const custom = createRevisionedStore({ key: 'custom', createEmpty: () => 0, decode: Number, encode: n => String(n), getStorage: () => storage })
  check('Feature-specific codec is supported', custom.commit(42, null) === '42' && custom.loadSnapshot().data === 42)
  let attempts = 0
  const racing = createRevisionedStore({ key: 'race', createEmpty: () => '', decode: raw => raw, getStorage: () => ({ getItem: () => ++attempts === 1 ? 'first' : 'second', setItem: () => {} }) })
  const consistent = racing.loadSnapshot()
  check('Snapshot cannot mix data from two separate reads', consistent.data === 'first' && consistent.revision === 'first' && attempts === 1)
  const folderKey = 'grammar-folders'
  const folders = createFolderStorage({ key: folderKey, version: 3, storage,
    migrate: (data: FolderData) => normalizeFolderData(data, { version: 3, legacyVersions: [2], getEntryId: item => item.entryId }) })
  check('Folder repository starts empty with its configured version', folders.load().version === 3 && folders.load().folders.length === 0)
  const legacyFolders = '{"version":2,"folders":[],"memberships":[]}'
  values.set(folderKey, legacyFolders)
  check('Folder migration is read-only', folders.load().version === 3 && values.get(folderKey) === legacyFolders)
  folders.save({ version: 2, folders: [], memberships: [] })
  check('Folder save retains original schema and current version', values.get(folderKey) === '{"version":3,"folders":[],"memberships":[]}')
  check('Folder persistence cannot affect feature entry snapshots', vocabulary.readRevision() === revision && grammar.loadSnapshot().data.entries[0] === 'grammar')
  values.set(folderKey, 'invalid')
  check('Corrupt folder JSON propagates without overwriting', throws(() => folders.load()) && values.get(folderKey) === 'invalid')
  return { passed, failed }
}
