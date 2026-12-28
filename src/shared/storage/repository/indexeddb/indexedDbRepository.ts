import { RepositoryError, MULTI_SCOPE_RECEIPT_FEATURE } from '../contracts'
import type { MultiScopeStudyRepository, MultiScopeRepositoryCommit, MultiScopeRepositoryReceipt, RepositoryCommit, RepositoryReadQuery, RepositoryReadResult, RepositoryReceipt, RepositoryRecords, RepositoryRevision, RepositoryScope, RepositoryStore } from '../contracts'
import { validateRepositoryCommit, validateRepositoryRead, validateMultiScopeCommit } from '../validation'
import { DATABASE_NAME, DATABASE_VERSION, SHARED_FOLDER_DATABASE_VERSION, RECEIPT_STORE, REVISION_STORE, createSchema, verifySchema, verifyOpenedSchema } from './schema'
import { canonicalJson, requestDigest } from './requestDigest'
import { decodeRecord, encodeRecord, recordKey, scopeKey } from './records'
import { readPage } from './queries'
import { idbRequest, storageError, transact } from './transactions'

export interface IndexedDbStudyRepository<R extends RepositoryRecords> extends MultiScopeStudyRepository<R> {
  /** Explicit lifetime: a version change or close invalidates this instance. */
  readonly databaseVersion: number
  close(): void
}

interface StoredReceipt { c: string; f: string; i: string; digest: string; revision: string }
interface StoredMultiReceipt { c: string; f: string; i: string; digest: string; revisions: MultiScopeRepositoryReceipt['revisions'] }
const validRevision = (value: unknown): value is string => typeof value === 'string' && !!value.trim()

async function readRevision(tx: IDBTransaction, scope: RepositoryScope): Promise<RepositoryRevision> {
  const raw: unknown = await idbRequest(tx.objectStore(REVISION_STORE).get(scopeKey(scope)))
  if (raw === undefined) return null
  const row = raw as { c?: unknown; f?: unknown; revision?: unknown } | null
  if (!row || row.c !== scope.collectionId || row.f !== scope.feature || !validRevision(row.revision)) throw new RepositoryError('corrupt', 'Invalid collection revision')
  return row.revision
}

function openDatabase(name: string, existingOnly: boolean, fenceSharedFolders: boolean): Promise<IDBDatabase> {
  if (!globalThis.indexedDB) return Promise.reject(new RepositoryError('unavailable', 'IndexedDB unavailable'))
  return new Promise((resolve, reject) => {
    let abandoned = false
    let upgradeError: unknown
    let request: IDBOpenDBRequest
    try { request = fenceSharedFolders ? indexedDB.open(name, SHARED_FOLDER_DATABASE_VERSION) : indexedDB.open(name) }
    catch (error) { reject(storageError(error)); return }
    request.onupgradeneeded = event => {
      if (abandoned) { request.transaction?.abort(); return }
      try {
        if (fenceSharedFolders && event.oldVersion === DATABASE_VERSION && request.transaction) {
          // No physical record/index change. Validate within the upgrade transaction.
          verifySchema(request.result, request.transaction)
        } else if (existingOnly || fenceSharedFolders) {
          throw new RepositoryError('unavailable', 'Existing database is missing or needs an unsupported upgrade')
        } else createSchema(request.result, event.oldVersion)
      }
      catch (error) { upgradeError = error; request.transaction?.abort() }
    }
    request.onblocked = () => {
      abandoned = true
      reject(new RepositoryError('unavailable', 'Database upgrade blocked; close other connections and retry'))
    }
    request.onerror = () => reject(storageError(upgradeError ?? request.error))
    request.onsuccess = async () => {
      const db = request.result
      if (abandoned) { db.close(); return }
      let versionChanged = false
      // Cooperate with concurrent upgrades even before the connection is
      // handed to the repository. Never publish an invalidated connection.
      db.onversionchange = () => { versionChanged = true; db.close() }
      db.onclose = () => { versionChanged = true }
      try {
        if (![DATABASE_VERSION, SHARED_FOLDER_DATABASE_VERSION].includes(db.version)) throw new RepositoryError('corrupt', 'Unsupported database version')
        await verifyOpenedSchema(db)
        if (versionChanged) throw new RepositoryError('unavailable', 'Database changed during opening; reopen before retrying')
        resolve(db)
      }
      catch (error) { db.close(); reject(storageError(error)) }
    }
  })
}

/** No database is opened by importing this module. Production integration and
 * migration deliberately occur in later milestones. */
export async function openIndexedDbRepository<R extends RepositoryRecords>(
  options: { name?: string; existingOnly?: boolean; fenceSharedFolders?: boolean } = {}
): Promise<IndexedDbStudyRepository<R>> {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.randomUUID) throw new RepositoryError('unavailable', 'Secure context required')
  if (options.name !== undefined && (typeof options.name !== 'string' || !options.name.trim())) throw new RepositoryError('invalid-request', 'Invalid database name')
  const db = await openDatabase(options.name ?? DATABASE_NAME, options.existingOnly === true, options.fenceSharedFolders === true)
  let closed = false
  function close() {
    closed = true
    db.close()
  }
  db.onversionchange = close
  db.onclose = () => { closed = true }
  function requireOpen() {
    if (closed) throw new RepositoryError('unavailable', 'Database connection closed; reopen before retrying')
  }

  return {
    databaseVersion: db.version,
    close,
    async read<K extends RepositoryStore>(scope: RepositoryScope, store: K, query: RepositoryReadQuery<K>, expectedRevision?: RepositoryRevision): Promise<RepositoryReadResult<R[K]>> {
      requireOpen()
      validateRepositoryRead(scope, store, query, expectedRevision)
      const partition = structuredClone(scope), selection = structuredClone(query)
      return transact(db, [REVISION_STORE, store], 'readonly', async tx => {
        const revision = await readRevision(tx, partition)
        if (expectedRevision !== undefined && revision !== expectedRevision) throw new RepositoryError('conflict', 'Read revision changed')
        const table = tx.objectStore(store)
        if (selection.kind === 'keys') {
          const values = await Promise.all(selection.ids.map(key => idbRequest(table.get(recordKey(partition, key)))))
          return { records: values.filter(value => value !== undefined).map(value => decodeRecord<R, K>(partition, store, value)), revision, nextCursor: null }
        }
        const { values, nextCursor } = await readPage(partition, store, table, selection, revision)
        return { records: values.map(value => decodeRecord<R, K>(partition, store, value)), revision, nextCursor }
      })
    },
    async commit(request: RepositoryCommit<R>): Promise<RepositoryReceipt> {
      requireOpen()
      validateRepositoryCommit(request)
      // Freeze the caller's intent and calculate digest before opening a transaction.
      const serialized = canonicalJson(request)
      const snapshot = JSON.parse(serialized) as RepositoryCommit<R>
      const prepared = snapshot.mutations.map(mutation => ({
        mutation,
        id: mutation.kind === 'delete' ? mutation.id : mutation.record.id,
        value: mutation.kind === 'delete' ? undefined : encodeRecord(snapshot.scope, mutation.store, mutation.record)
      }))
      let digest: string
      try { digest = await requestDigest(serialized) } catch (error) { throw storageError(error) }
      requireOpen()
      const { scope, expectedRevision, operationId } = snapshot
      const stores = [...new Set([REVISION_STORE, RECEIPT_STORE, ...prepared.map(item => item.mutation.store)])]
      return transact(db, stores, 'readwrite', async tx => {
        const receiptTable = tx.objectStore(RECEIPT_STORE)
        const prior = await idbRequest(receiptTable.get(recordKey(scope, operationId))) as StoredReceipt | undefined
        if (prior !== undefined) {
          if (!prior || prior.c !== scope.collectionId || prior.f !== scope.feature || prior.i !== operationId ||
              !/^[a-f0-9]{64}$/.test(prior.digest) || !validRevision(prior.revision)) throw new RepositoryError('corrupt', 'Invalid operation receipt')
          if (prior.digest !== digest) throw new RepositoryError('operation-id-reused', 'Different request with same operation ID')
          return { operationId, revision: prior.revision, replayed: true }
        }
        const current = await readRevision(tx, scope)
        if (current !== expectedRevision) throw new RepositoryError('conflict', 'Commit revision changed')
        // Existence checks and writes occur in the SAME native transaction.
        // Check only keys, not full record bodies or other collections.
        for (const { mutation, id, value } of prepared) {
          const store = tx.objectStore(mutation.store)
          const key = recordKey(scope, id)
          if (mutation.kind === 'insert') await idbRequest(store.add(value))
          else {
            const exists = await idbRequest(store.getKey(key))
            if (exists === undefined) throw new RepositoryError('not-found', 'Record missing')
            if (mutation.kind === 'delete') await idbRequest(store.delete(key))
            else await idbRequest(store.put(value))
          }
        }
        const revision = crypto.randomUUID()
        await idbRequest(tx.objectStore(REVISION_STORE).put({ c: scope.collectionId, f: scope.feature, revision }))
        await idbRequest(receiptTable.add({ c: scope.collectionId, f: scope.feature, i: operationId, digest, revision } satisfies StoredReceipt))
        return { operationId, revision, replayed: false }
      })
    },
    async commitAcrossScopes(request: MultiScopeRepositoryCommit<R>): Promise<MultiScopeRepositoryReceipt> {
      requireOpen()
      // Freeze the whole plan before the first await. The collection identity
      // is shared by every participant and cannot be overridden per row.
      const serialized = canonicalJson(request)
      const snapshot = JSON.parse(serialized) as MultiScopeRepositoryCommit<R>
      validateMultiScopeCommit(snapshot)
      const { collectionId, operationId, participants } = snapshot
      const receiptScope = { collectionId, feature: MULTI_SCOPE_RECEIPT_FEATURE }
      const prepared = participants.flatMap(participant => {
        const scope = { collectionId, feature: participant.feature }
        return participant.mutations.map(mutation => ({
          scope, mutation,
          id: mutation.kind === 'delete' ? mutation.id : mutation.record.id,
          value: mutation.kind === 'delete' ? undefined : encodeRecord(scope, mutation.store, mutation.record)
        }))
      })
      let digest: string
      try { digest = await requestDigest(serialized) } catch (error) { throw storageError(error) }
      requireOpen()
      const stores = [...new Set([REVISION_STORE, RECEIPT_STORE, ...prepared.map(item => item.mutation.store)])]
      return transact(db, stores, 'readwrite', async tx => {
        const receiptTable = tx.objectStore(RECEIPT_STORE)
        const prior = await idbRequest(receiptTable.get(recordKey(receiptScope, operationId))) as StoredMultiReceipt | undefined
        if (prior !== undefined) {
          if (!prior || prior.c !== collectionId || prior.f !== receiptScope.feature || prior.i !== operationId ||
              !/^[a-f0-9]{64}$/.test(prior.digest)) throw new RepositoryError('corrupt', 'Invalid multi-scope receipt')
          if (prior.digest !== digest) throw new RepositoryError('operation-id-reused', 'Different multi-scope request with same operation ID')
          if (!Array.isArray(prior.revisions) || prior.revisions.length !== participants.length ||
              participants.some((p, i) => {
                const row = prior.revisions[i]
                return !row || row.feature !== p.feature || (p.mutations.length
                  ? !validRevision(row.revision) || row.revision === p.expectedRevision
                  : row.revision !== p.expectedRevision)
              })) throw new RepositoryError('corrupt', 'Invalid multi-scope receipt revisions')
          return { operationId, revisions: prior.revisions, replayed: true }
        }
        // Check ALL participants before the first write, including read-only
        // dependencies. Native transaction locking excludes concurrent writers.
        for (const p of participants) {
          const current = await readRevision(tx, { collectionId, feature: p.feature })
          if (current !== p.expectedRevision) throw new RepositoryError('conflict', 'Commit revision changed: ' + p.feature)
        }
        for (const { scope, mutation, id, value } of prepared) {
          const table = tx.objectStore(mutation.store)
          const key = recordKey(scope, id)
          if (mutation.kind === 'insert') await idbRequest(table.add(value))
          else {
            if (await idbRequest(table.getKey(key)) === undefined) throw new RepositoryError('not-found', 'Record missing')
            if (mutation.kind === 'delete') await idbRequest(table.delete(key))
            else await idbRequest(table.put(value))
          }
        }
        const revisions: { feature: string; revision: RepositoryRevision }[] = []
        for (const p of participants) {
          const revision = p.mutations.length ? crypto.randomUUID() : p.expectedRevision
          if (p.mutations.length) await idbRequest(tx.objectStore(REVISION_STORE).put({ c: collectionId, f: p.feature, revision }))
          revisions.push({ feature: p.feature, revision })
        }
        await idbRequest(receiptTable.add({ c: collectionId, f: receiptScope.feature, i: operationId, digest, revisions } satisfies StoredMultiReceipt))
        return { operationId, revisions, replayed: false }
      })
    }
  }
}
