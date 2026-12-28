import { RepositoryError } from '../contracts'
import type { RepositoryCommit, RepositoryErrorCode, ReviewHistoryRecord } from '../contracts'
import { openIndexedDbRepository } from '../indexeddb/indexedDbRepository'
import type { IndexedDbStudyRepository } from '../indexeddb/indexedDbRepository'
import { canonicalJson } from '../indexeddb/requestDigest'
import { DATABASE_VERSION, RECEIPT_STORE, SHARED_FOLDER_DATABASE_VERSION } from '../indexeddb/schema'
import { idbRequest, transact } from '../indexeddb/transactions'
import { verifySharedFolderRepository } from '../../../folders/repository/tests/sharedFolderRepositoryTests'
import { verifyMultiScopeRepositoryContract } from './multiScopeRepositoryTests'
import { verifyRepositoryContract } from './repositoryContractTests'
import type { TestRecords } from './repositoryContractTests'

function rawOpen(name: string, version?: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = version === undefined ? indexedDB.open(name) : indexedDB.open(name, version)
    let abandoned = false
    request.onsuccess = () => { if (abandoned) request.result.close(); else resolve(request.result) }
    request.onerror = () => reject(request.error)
    request.onblocked = () => { abandoned = true; reject(new Error('Test database open blocked')) }
  })
}
function removeTestDatabase(name: string): Promise<void> {
  if (!name.startsWith('japanese-study-f7c5b-test-')) throw new Error('Refusing to delete non-test database')
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Test database cleanup blocked'))
  })
}

export async function runIndexedDbBrowserTests() {
  let passed = 0, failed = 0
  const failures: string[] = []
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; failures.push(label); console.error(label) }
  }
  async function rejects(action: () => Promise<unknown>, code: RepositoryErrorCode) {
    try { await action(); return false } catch (error) { return error instanceof RepositoryError && error.code === code }
  }
  const name = 'japanese-study-f7c5b-test-' + crypto.randomUUID()
  const names = [name, name + '-invalid']
  const opened: IndexedDbStudyRepository<TestRecords>[] = []
  const rawConnections: IDBDatabase[] = []
  async function open() {
    const repository = await openIndexedDbRepository<TestRecords>({ name })
    opened.push(repository)
    return repository
  }
  try {
    const first = await open()
    const contract = await verifyRepositoryContract(first)
    const scope = { collectionId: 'browser-fixture', feature: 'vocabulary' }
    const keys = (ids: string[]) => ({ kind: 'keys' as const, ids })
    const page = (limit: number) => ({ kind: 'page' as const, filter: { kind: 'all' as const }, limit })
    const event: ReviewHistoryRecord = { id: 'review-z', cardId: 'card', sequence: 0, timestamp: 123, rating: 'easy', mode: 'scheduled', intervalBefore: 10, intervalAfter: 4320, stageBefore: 'learning', stageAfter: 'review', schedulerId: 'sm2', schedulerVersion: 1 }
    const entry = { id: 'entry', position: 0, label: 'original' }
    const card = { id: 'card', position: 0, entryId: entry.id, dueAt: 99, interval: 10, direction: 'japanese' }
    const batch: RepositoryCommit<TestRecords> = { scope, expectedRevision: null, operationId: 'seed', mutations: [
      { store: 'entries', kind: 'insert', record: entry },
      { store: 'cards', kind: 'insert', record: card },
      { store: 'cards', kind: 'insert', record: { ...card, id: 'card-a', position: 1 } },
      { store: 'cards', kind: 'insert', record: { ...card, id: 'card-later', position: 2, dueAt: 100 } },
      { store: 'folders', kind: 'insert', record: { id: 'null-parent', position: 0, parentId: null, name: 'Legacy', createdAt: 0, updatedAt: 0 } },
      { store: 'reviewHistory', kind: 'insert', record: event },
      { store: 'reviewHistory', kind: 'insert', record: { ...event, id: 'review-a', sequence: 1 } },
      { store: 'reviewHistory', kind: 'insert', record: { ...event, id: 'review-later', sequence: 2, timestamp: 124 } }
    ] }
    const pending = first.commit(batch)
    entry.label = 'caller changed after invocation'
    const seed = await pending
    const originalBatch = { ...batch, mutations: batch.mutations.map(m => m.store === 'entries' && m.kind !== 'delete' ? { ...m, record: { ...m.record, label: 'original' } } : m) }
    check('Snapshot captured before asynchronous hashing', (await first.read(scope, 'entries', keys(['entry']))).records[0]?.label === 'original')
    first.close()
    check('Closed instance rejects access', await rejects(() => first.read(scope, 'entries', page(10)), 'unavailable'))
    const a = await open()
    check('Closed and reopened database retains data and revision', (await a.read(scope, 'cards', keys(['card']), seed.revision)).records[0]?.interval === 10)
    const replay = await a.commit(originalBatch)
    check('Receipt replay survives close and reopen', replay.replayed && replay.revision === seed.revision)
    const reordered = { mutations: originalBatch.mutations, operationId: originalBatch.operationId, expectedRevision: originalBatch.expectedRevision, scope: originalBatch.scope }
    check('Canonical property ordering permits equivalent request retry', (await a.commit(reordered)).replayed)
    const raw = await rawOpen(name)
    rawConnections.push(raw)
    const saved = await transact(raw, ['reviewHistory', RECEIPT_STORE], 'readonly', async tx => ({
      event: await idbRequest(tx.objectStore('reviewHistory').get([scope.collectionId, scope.feature, event.id])),
      receipt: await idbRequest(tx.objectStore(RECEIPT_STORE).get([scope.collectionId, scope.feature, 'seed']))
    }))
    check('Physical history uses compact numeric rating and scheduler', saved.event.d.r === 3 && saved.event.d.s === 1 && saved.event.d.z === 1)
    check('Physical history omits duplicate ID, scheduled mode and unapproved metrics', saved.event.i === event.id && !('id' in saved.event.d) && !('m' in saved.event.d) && !('responseTime' in saved.event.d) && !('previousDueDate' in saved.event.d))
    check('Durable receipt has SHA-256 digest, not full payload', /^[a-f0-9]{64}$/.test(saved.receipt.digest) && !('mutations' in saved.receipt) && saved.receipt.revision === seed.revision)
    const byCard = { kind: 'page' as const, filter: { kind: 'byCard' as const, cardId: 'card' }, limit: 1 }
    const h1 = await a.read(scope, 'reviewHistory', byCard, seed.revision)
    const h2 = await a.read(scope, 'reviewHistory', { ...byCard, cursor: h1.nextCursor! }, seed.revision)
    const h3 = await a.read(scope, 'reviewHistory', { ...byCard, cursor: h2.nextCursor! }, seed.revision)
    check('History keyset pages preserve sequence despite ID and timestamp ties', [h1,h2,h3].map(p => p.records[0]?.id).join() === 'review-z,review-a,review-later' && h3.nextCursor === null)
    const time = { kind: 'page' as const, filter: { kind: 'timeRange' as const, fromInclusive: 123, toExclusive: 124 }, limit: 1 }
    const t1 = await a.read(scope, 'reviewHistory', time, seed.revision)
    const t2 = await a.read(scope, 'reviewHistory', { ...time, cursor: t1.nextCursor! }, seed.revision)
    check('Time index keyset pages use ID tie-break and exclusive upper bound', t1.records[0]?.id === 'review-a' && t2.records[0]?.id === 'review-z' && t2.nextCursor === null)
    const due = { kind: 'page' as const, filter: { kind: 'dueBy' as const, at: 99 }, limit: 1 }
    const d1 = await a.read(scope, 'cards', due, seed.revision)
    const d2 = await a.read(scope, 'cards', { ...due, cursor: d1.nextCursor! }, seed.revision)
    check('Due index pages use inclusive timestamp and ID tie-break', d1.records[0]?.id === 'card' && d2.records[0]?.id === 'card-a' && d2.nextCursor === null)
    check('Nullable folder parent query works', (await a.read(scope, 'folders', { kind: 'page', filter: { kind: 'byParent', parentId: null }, limit: 2 }, seed.revision)).records[0]?.id === 'null-parent')
    const bad: RepositoryCommit<TestRecords> = { scope, expectedRevision: seed.revision, operationId: 'rollback', mutations: [
      { store: 'entries', kind: 'replace', record: { ...entry, label: 'not committed' } },
      { store: 'cards', kind: 'insert', record: card }
    ] }
    check('Real second-write constraint aborts an earlier successful request', await rejects(() => a.commit(bad), 'already-exists'))
    check('Native abort preserves earlier record and collection revision', (await a.read(scope, 'entries', keys(['entry']), seed.revision)).records[0]?.label === 'original')
    const missingReceipt = await transact(raw, [RECEIPT_STORE], 'readonly', tx => idbRequest(tx.objectStore(RECEIPT_STORE).get([scope.collectionId, scope.feature, bad.operationId])))
    check('Failed transaction leaves no receipt', missingReceipt === undefined)
    const b = await open()
    const multiScope = await verifyMultiScopeRepositoryContract(a,b)
    const folderRepo = await openIndexedDbRepository({name})
    let sharedFolders
    try { sharedFolders = await verifySharedFolderRepository(folderRepo) }
    finally { folderRepo.close() }
    const edit = (operationId: string): RepositoryCommit<TestRecords> => ({ scope, expectedRevision: seed.revision, operationId, mutations: [{ store: 'entries', kind: 'replace', record: { ...entry, label: operationId } }] })
    const race = await Promise.allSettled([a.commit(edit('left')), b.commit(edit('right'))])
    check('Competing native transactions on separate connections have one winner', race.filter(r => r.status === 'fulfilled').length === 1)
    check('Competing native transaction reports stale revision', race.some(r => r.status === 'rejected' && r.reason instanceof RepositoryError && r.reason.code === 'conflict'))
    const current = await b.read(scope, 'entries', keys(['entry']))
    check('Connection observes winner revision', current.revision !== seed.revision && ['left','right'].includes(current.records[0]?.label))
    check('Old history cursor rejects after unrelated entry write', await rejects(() => a.read(scope, 'reviewHistory', { ...byCard, cursor: h1.nextCursor! }, seed.revision), 'conflict'))
    const parallel = { ...edit('identical'), expectedRevision: current.revision }
    const same = await Promise.all([a.commit(parallel), b.commit(parallel)])
    check('Concurrent identical submissions execute once', same[0].revision === same[1].revision && same.filter(r => r.replayed).length === 1)
    check('Decoded review still equals original event', canonicalJson((await a.read(scope, 'reviewHistory', keys([event.id]))).records[0]) === canonicalJson(event))
    // Inject a corrupt codec version into this disposable test database only.
    await transact(raw, ['reviewHistory'], 'readwrite', tx => idbRequest(tx.objectStore('reviewHistory').put({ ...saved.event, d: { ...saved.event.d, z: 99 } })))
    check('Unknown persisted codec version fails closed', await rejects(() => a.read(scope, 'reviewHistory', keys([event.id])), 'corrupt'))
    await transact(raw, ['reviewHistory'], 'readwrite', tx => idbRequest(tx.objectStore('reviewHistory').put(saved.event)))
    const ordered = { kind: 'page' as const, filter: { kind: 'byCardOrder' as const }, limit: 10 }
    check('Scope-wide history index returns all sequences', (await a.read(scope, 'reviewHistory', ordered)).records.map(r => r.id).join() === 'review-z,review-a,review-later')
    // Remove the indexed card key without deleting the underlying primary row.
    const missingIndexKey = { ...saved.event.d }
    delete missingIndexKey.k
    await transact(raw, ['reviewHistory'], 'readwrite', tx => idbRequest(tx.objectStore('reviewHistory').put({ ...saved.event, d: missingIndexKey })))
    check('Scope-wide scan detects unindexed corrupted history', await rejects(() => a.read(scope, 'reviewHistory', ordered), 'corrupt'))

    // Reopen the connection and verify a durable multi-scope receipt.
    const reopen = await open()
    const crossPlan = { collectionId:'browser-replay', operationId:'reopen', participants:[
      { feature:'folders', expectedRevision:null, mutations:[{store:'folders' as const,kind:'insert' as const,record:{id:'f',position:0,parentId:null,name:'Test',createdAt:0,updatedAt:0}}] },
      { feature:'grammar', expectedRevision:null, mutations:[] }
    ] }
    const crossReceipt = await reopen.commitAcrossScopes(crossPlan)
    reopen.close()
    const again = await open()
    const crossReplay = await again.commitAcrossScopes(crossPlan)
    check('Multi-scope durable receipt survives reopening', crossReplay.replayed && canonicalJson(crossReplay.revisions) === canonicalJson(crossReceipt.revisions))
    again.close()
    raw.close()
    const upgrade = await rawOpen(name, 3)
    rawConnections.push(upgrade)
    check('Version change closes both active adapter connections', await rejects(() => a.read(scope, 'entries', page(1)), 'unavailable') && await rejects(() => b.read(scope, 'entries', page(1)), 'unavailable'))
    upgrade.close()
    check('Newer unsupported database version rejected', await rejects(() => openIndexedDbRepository({ name }), 'corrupt'))
    const malformed = await rawOpen(names[1], 1)
    rawConnections.push(malformed)
    malformed.close()
    check('Invalid physical schema rejected on open', await rejects(() => openIndexedDbRepository({ name: names[1] }), 'corrupt'))
    // Match collection rehearsal's immediate open -> close -> fence -> close
    // -> delete sequence, without arbitrary sleeps or retries. Repeat on
    // distinct disposable databases to exercise native connection timing.
    for (let i = 0; i < 8; i++) {
      const lifecycleName = name + '-lifecycle-' + i
      names.push(lifecycleName)
      const initial = await openIndexedDbRepository<TestRecords>({ name: lifecycleName })
      const initialVersion = initial.databaseVersion
      initial.close()
      const fenced = await openIndexedDbRepository<TestRecords>({ name: lifecycleName, existingOnly: true, fenceSharedFolders: true })
      const fencedVersion = fenced.databaseVersion
      fenced.close()
      await removeTestDatabase(lifecycleName)
      names.pop()
      check('Immediate close, fence and delete succeeds: ' + (i + 1), initialVersion === DATABASE_VERSION && fencedVersion === SHARED_FOLDER_DATABASE_VERSION)
    }
    return { contract, multiScope, sharedFolders, browser: { passed, failed }, failures }
  } finally {
    for (const repo of opened) repo.close()
    for (const db of rawConnections) db.close()
    for (const dbName of names) await removeTestDatabase(dbName)
  }
}
