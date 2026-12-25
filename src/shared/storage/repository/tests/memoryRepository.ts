import { RepositoryError } from '../contracts'
import type { MultiScopeStudyRepository, MultiScopeRepositoryCommit, MultiScopeRepositoryReceipt, RepositoryCommit, RepositoryReadQuery, RepositoryReadResult, RepositoryReceipt, RepositoryRecords, RepositoryRevision, RepositoryScope, RepositoryStore } from '../contracts'
import { canonicalJson } from '../indexeddb/requestDigest'
import { encodeRecord } from '../indexeddb/records'
import { validateRepositoryCommit, validateRepositoryRead, validateMultiScopeCommit } from '../validation'

type RecordValue = RepositoryRecords[RepositoryStore]
type State = {
  revision: RepositoryRevision
  records: Map<RepositoryStore, Map<string, RecordValue>>
  receipts: Map<string, { request: string; receipt: RepositoryReceipt }>
}
const empty = (): State => ({ revision: null, records: new Map(), receipts: new Map() })
const scopeKey = (scope: RepositoryScope) => JSON.stringify([scope.collectionId, scope.feature])
const compareId = (a: RecordValue, b: RecordValue) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0

/** Deliberately test-only: a synchronous, staged Map behind an async port.
 * Not a production backend, not a durability or performance simulation. */
export function createMemoryRepository<R extends RepositoryRecords>(): MultiScopeStudyRepository<R> {
  const states = new Map<string, State>()
  const multiReceipts = new Map<string, { request: string; receipt: MultiScopeRepositoryReceipt }>()
  let sequence = 0
  return {
    async read<K extends RepositoryStore>(
      scope: RepositoryScope, store: K, query: RepositoryReadQuery<K>, expectedRevision?: RepositoryRevision
    ): Promise<RepositoryReadResult<R[K]>> {
      validateRepositoryRead(scope, store, query, expectedRevision)
      const state = states.get(scopeKey(scope)) ?? empty()
      if (expectedRevision !== undefined && expectedRevision !== state.revision) throw new RepositoryError('conflict', 'Read revision changed')
      const table = state.records.get(store) ?? new Map<string, RecordValue>()
      if (query.kind === 'keys') {
        const records = query.ids.flatMap(id => {
          const record = table.get(id)
          return record ? [record] : []
        })
        return { records: structuredClone(records) as R[K][], revision: state.revision, nextCursor: null }
      }
      const filter = query.filter
      let records = [...table.values()].sort(compareId)
      switch (filter.kind) {
        case 'all': break
        case 'byEntry': records = records.filter(r => 'entryId' in r && r.entryId === filter.entryId); break
        case 'byFolder': records = records.filter(r => 'folderId' in r && r.folderId === filter.folderId); break
        case 'byParent': records = records.filter(r => 'parentId' in r && r.parentId === filter.parentId); break
        case 'byCardOrder':
          records = records.filter((r): r is R['reviewHistory'] => 'cardId' in r)
            .sort((a, b) => (a.cardId < b.cardId ? -1 : a.cardId > b.cardId ? 1 : 0) || a.sequence - b.sequence || compareId(a, b))
          break
        case 'byCard':
          records = records.filter((r): r is R['reviewHistory'] => 'cardId' in r && r.cardId === filter.cardId)
            .sort((a, b) => a.sequence - b.sequence || compareId(a, b))
          break
        case 'dueBy':
          records = records.filter((r): r is R['cards'] => 'dueAt' in r && r.dueAt <= filter.at)
            .sort((a, b) => a.dueAt - b.dueAt || compareId(a, b))
          break
        case 'timeRange':
          records = records.filter((r): r is R['reviewHistory'] => 'timestamp' in r && r.timestamp >= filter.fromInclusive && r.timestamp < filter.toExclusive)
            .sort((a, b) => a.timestamp - b.timestamp || compareId(a, b))
          break
      }
      const signature = JSON.stringify([scopeKey(scope), store, filter, state.revision])
      let start = 0
      if (query.cursor !== undefined) {
        try {
          const cursor: unknown = JSON.parse(query.cursor)
          if (!Array.isArray(cursor) || cursor.length !== 2 || cursor[0] !== signature ||
            !Number.isSafeInteger(cursor[1]) || cursor[1] <= 0 || cursor[1] >= records.length) throw new Error('Invalid offset')
          start = cursor[1] as number
        } catch {
          throw new RepositoryError('invalid-request', 'Invalid cursor')
        }
      }
      const end = start + query.limit
      return { records: structuredClone(records.slice(start, end)) as R[K][], revision: state.revision,
        nextCursor: end < records.length ? JSON.stringify([signature, end]) : null }
    },
    async commit(request: RepositoryCommit<R>): Promise<RepositoryReceipt> {
      validateRepositoryCommit(request)
      const key = scopeKey(request.scope)
      const previous = states.get(key) ?? empty()
      const serialized = JSON.stringify(request)
      const existing = previous.receipts.get(request.operationId)
      if (existing) {
        if (existing.request !== serialized) throw new RepositoryError('operation-id-reused', 'Different request with same operation ID')
        return { ...existing.receipt, replayed: true }
      }
      if (previous.revision !== request.expectedRevision) throw new RepositoryError('conflict', 'Commit revision changed')
      const records = new Map(previous.records)
      const touched = new Set<RepositoryStore>()
      for (const change of request.mutations) {
        if (!touched.has(change.store)) {
          records.set(change.store, new Map(records.get(change.store)))
          touched.add(change.store)
        }
        const table = records.get(change.store)!
        const id = change.kind === 'delete' ? change.id : change.record.id
        if (change.kind === 'insert' && table.has(id)) throw new RepositoryError('already-exists', 'Record exists')
        if (change.kind !== 'insert' && !table.has(id)) throw new RepositoryError('not-found', 'Record missing')
        if (change.kind === 'delete') table.delete(id)
        else table.set(id, structuredClone(change.record))
      }
      const receipt = { operationId: request.operationId, revision: 'revision:' + ++sequence, replayed: false }
      const receipts = new Map(previous.receipts)
      receipts.set(request.operationId, { request: serialized, receipt })
      states.set(key, { records, receipts, revision: receipt.revision })
      return { ...receipt }
    },
    async commitAcrossScopes(request: MultiScopeRepositoryCommit<R>): Promise<MultiScopeRepositoryReceipt> {
      const serialized = canonicalJson(request)
      const snapshot = JSON.parse(serialized) as MultiScopeRepositoryCommit<R>
      validateMultiScopeCommit(snapshot)
      const { collectionId, operationId, participants } = snapshot
      const receiptKey = JSON.stringify([collectionId, operationId])
      // Match native validation of records before accessing any committed state.
      for (const p of participants) for (const mutation of p.mutations) {
        if (mutation.kind !== 'delete') encodeRecord({ collectionId, feature: p.feature }, mutation.store, mutation.record)
      }
      const prior = multiReceipts.get(receiptKey)
      if (prior) {
        if (prior.request !== serialized) throw new RepositoryError('operation-id-reused', 'Different multi-scope request with same operation ID')
        return structuredClone({ ...prior.receipt, replayed: true })
      }
      for (const p of participants) {
        const current = states.get(scopeKey({ collectionId, feature: p.feature })) ?? empty()
        if (current.revision !== p.expectedRevision) throw new RepositoryError('conflict', 'Commit revision changed')
      }
      // Stage all changes before publishing ANY state or receipt.
      const staged = new Map<string, State>()
      const revisions: { feature: string; revision: RepositoryRevision }[] = []
      for (const p of participants) {
        const key = scopeKey({ collectionId, feature: p.feature })
        const previous = states.get(key) ?? empty()
        if (!p.mutations.length) {
          revisions.push({ feature: p.feature, revision: previous.revision })
          continue
        }
        const records = new Map(previous.records)
        const touched = new Set<RepositoryStore>()
        for (const change of p.mutations) {
          if (!touched.has(change.store)) {
            records.set(change.store, new Map(records.get(change.store)))
            touched.add(change.store)
          }
          const table = records.get(change.store)!
          const id = change.kind === 'delete' ? change.id : change.record.id
          if (change.kind === 'insert' && table.has(id)) throw new RepositoryError('already-exists', 'Record exists')
          if (change.kind !== 'insert' && !table.has(id)) throw new RepositoryError('not-found', 'Record missing')
          if (change.kind === 'delete') table.delete(id)
          else table.set(id, structuredClone(change.record))
        }
        const revision = 'revision:' + ++sequence
        staged.set(key, { ...previous, revision, records })
        revisions.push({ feature: p.feature, revision })
      }
      for (const [key, state] of staged) states.set(key, state)
      const receipt: MultiScopeRepositoryReceipt = { operationId, revisions, replayed: false }
      multiReceipts.set(receiptKey, { request: serialized, receipt })
      return structuredClone(receipt)
    }
  }
}
