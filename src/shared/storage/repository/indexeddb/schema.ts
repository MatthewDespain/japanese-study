import { REPOSITORY_STORES, RepositoryError } from '../contracts'
import type { RepositoryStore } from '../contracts'
import { transact } from './transactions'

export const DATABASE_NAME = 'japanese-study-records'
export const DATABASE_VERSION = 1
/** Version-only fence: identical stores/indexes, but old clients request v1. */
export const SHARED_FOLDER_DATABASE_VERSION = 2
export const REVISION_STORE = '_revisions'
export const RECEIPT_STORE = '_receipts'
export const PRIMARY_KEY = ['c','f','i']
export const INDEXES: Record<RepositoryStore, Record<string, string[]>> = {
  entries: {},
  cards: { byEntry: ['c','f','d.entryId','i'], dueBy: ['c','f','d.dueAt','i'] },
  reviewHistory: { byCard: ['c','f','d.k','d.q','i'], timeRange: ['c','f','d.t','i'] },
  folders: { byParent: ['c','f','p','i'] },
  folderMemberships: { byEntry: ['c','f','d.entryId','i'], byFolder: ['c','f','d.folderId','i'] },
  dailyUsage: {},
  settings: {}
}

export function createSchema(db: IDBDatabase, oldVersion: number) {
  if (oldVersion !== 0) throw new RepositoryError('corrupt', 'Unsupported database upgrade')
  for (const name of REPOSITORY_STORES) {
    const store = db.createObjectStore(name, { keyPath: PRIMARY_KEY })
    for (const [index, path] of Object.entries(INDEXES[name])) store.createIndex(index, path, { unique: true })
  }
  db.createObjectStore(REVISION_STORE, { keyPath: ['c','f'] })
  db.createObjectStore(RECEIPT_STORE, { keyPath: PRIMARY_KEY })
}

const names = [...REPOSITORY_STORES, REVISION_STORE, RECEIPT_STORE] as const
function verifyStoreNames(db: IDBDatabase) {
  if (db.objectStoreNames.length !== names.length || names.some(name => !db.objectStoreNames.contains(name))) throw new RepositoryError('corrupt', 'Database stores differ from expected schema')
}

/** Synchronous validation inside the caller-owned transaction. */
export function verifySchema(db: IDBDatabase, tx: IDBTransaction) {
  verifyStoreNames(db)
  for (const name of names) {
    const store = tx.objectStore(name)
    const expected = name === REVISION_STORE ? ['c','f'] : PRIMARY_KEY
    const indexes = name === REVISION_STORE || name === RECEIPT_STORE ? {} : INDEXES[name]
    if (JSON.stringify(store.keyPath) !== JSON.stringify(expected) || store.autoIncrement ||
      store.indexNames.length !== Object.keys(indexes).length) throw new RepositoryError('corrupt', 'Invalid object store schema: ' + name)
    for (const [indexName, keyPath] of Object.entries(indexes)) {
      if (!store.indexNames.contains(indexName)) throw new RepositoryError('corrupt', 'Missing index: ' + indexName)
      const index = store.index(indexName)
      if (JSON.stringify(index.keyPath) !== JSON.stringify(keyPath) || !index.unique || index.multiEntry) throw new RepositoryError('corrupt', 'Invalid index: ' + indexName)
    }
  }
}

/** Wait for the schema-validation transaction itself to finish before the
 * repository is published. Otherwise immediate close + upgrade/delete can
 * find its connection still close-pending and emit a false blocked failure. */
export async function verifyOpenedSchema(db: IDBDatabase): Promise<void> {
  verifyStoreNames(db)
  await transact(db, [...names], 'readonly', async tx => verifySchema(db, tx))
}
