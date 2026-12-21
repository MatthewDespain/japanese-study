/** Synchronous persistence boundary for local data. No browser dependency until used. */
export type StringStorage = Pick<Storage, 'getItem' | 'setItem'>
export interface StoredSnapshot<T> {
  data: T
  revision: string | null
}
export interface RevisionedStore<T> {
  loadSnapshot(): StoredSnapshot<T>
  readRevision(): string | null
  save(data: T): void
  commit(data: T, expected: string | null): string
}

export class StorageConflictError extends Error {
  constructor(message = 'Saved data changed. Reload before saving.') {
    super(message)
    this.name = 'StorageConflictError'
  }
}

interface Options<T> {
  key: string
  createEmpty: () => T
  decode: (raw: string) => T
  encode?: (data: T) => string
  getStorage?: () => StringStorage
  conflictMessage?: string
  beforeWrite?: () => void
}

/** Read the data and its revision from the SAME raw value, without migrating on disk.
 * A localStorage compare-before-write is not an atomic cross-tab transaction.
 * Remote persistence will require an asynchronous, server-enforced revision contract.
 */
export function createRevisionedStore<T>({ key, createEmpty, decode, encode = data => JSON.stringify(data), getStorage = () => localStorage, conflictMessage, beforeWrite }: Options<T>): RevisionedStore<T> {
  return {
    loadSnapshot() {
      const revision = getStorage().getItem(key)
      return { revision, data: revision ? decode(revision) : createEmpty() }
    },
    readRevision() { return getStorage().getItem(key) },
    save(data) { beforeWrite?.(); getStorage().setItem(key, encode(data)) },
    commit(data, expected) {
      beforeWrite?.()
      const storage = getStorage()
      if (storage.getItem(key) !== expected) throw new StorageConflictError(conflictMessage)
      const revision = encode(data)
      storage.setItem(key, revision)
      return revision
    }
  }
}
