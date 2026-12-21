import { RepositoryError } from '../contracts'

export function storageError(error: unknown): RepositoryError {
  if (error instanceof RepositoryError) return error
  if (error instanceof DOMException) {
    if (error.name === 'QuotaExceededError') return new RepositoryError('quota', error.message)
    if (error.name === 'ConstraintError') return new RepositoryError('already-exists', error.message)
    if (['DataError','DataCloneError'].includes(error.name)) return new RepositoryError('invalid-request', error.message)
    if (['VersionError','NotFoundError'].includes(error.name)) return new RepositoryError('corrupt', error.message)
  }
  return new RepositoryError('unavailable', error instanceof Error ? error.message : 'IndexedDB request failed')
}

export function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(storageError(request.error))
  })
}

/** Only IndexedDB request promises may be awaited inside work. No timers,
 * hashing, network calls or other event-loop tasks inside an open transaction. */
export async function transact<T>(db: IDBDatabase, stores: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T>): Promise<T> {
  let tx: IDBTransaction
  try { tx = mode === 'readwrite' ? db.transaction(stores, mode, { durability: 'strict' }) : db.transaction(stores, mode) }
  catch (error) { throw storageError(error) }
  let completed = false
  const completion = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => { completed = true; resolve() }
    tx.onabort = () => reject(storageError(tx.error ?? new Error('Transaction aborted')))
  })
  // The transaction may abort before work's request promise rejects.
  void completion.catch(() => {})
  try {
    const result = await work(tx)
    await completion
    return result
  } catch (error) {
    if (!completed) {
      try { tx.abort() } catch { /* May already be aborted or committed. */ }
    }
    try { await completion } catch { /* Prefer the original request/domain error. */ }
    if (completed && mode === 'readwrite') throw new RepositoryError('unknown-outcome', 'Transaction completed before an error; retry the identical operation')
    throw storageError(error)
  }
}
