import { RepositoryError } from '../contracts'
import type { AsyncStudyRepository, RepositoryCommit, RepositoryErrorCode, RepositoryRecords, ReviewHistoryRecord, StudyCardRecord } from '../contracts'
import { membershipRecordId, MAX_REPOSITORY_PAGE_SIZE } from '../validation'
import { createMemoryRepository } from './memoryRepository'

interface TestEntry { id: string; position: number; label: string }
interface TestCard extends StudyCardRecord { direction: string; interval: number }
export type TestRecords = RepositoryRecords<TestEntry, TestCard>

/** Reuse against a fresh isolated IndexedDB test adapter in F.7C.5B.
 * Domain validation, real storage failures and migration parity need separate tests. */
export async function verifyRepositoryContract(repo: AsyncStudyRepository<TestRecords>) {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(label) }
  }
  async function rejects(action: () => Promise<unknown>, code: RepositoryErrorCode): Promise<boolean> {
    try { await action(); return false } catch (error) { return error instanceof RepositoryError && error.code === code }
  }
  const scope = { collectionId: 'test', feature: 'vocabulary' }
  const grammar = { ...scope, feature: 'grammar' }
  const another = { ...scope, collectionId: 'other' }
  const keys = (ids: string[]) => ({ kind: 'keys' as const, ids })
  const all = (limit = 100) => ({ kind: 'page' as const, filter: { kind: 'all' as const }, limit })
  const get = (id: string) => repo.read(scope, 'entries', keys([id]))
  const newEntry = { id: 'entry', position: 0, label: '地理' }
  const card: TestCard = { id: 'card', position: 0, entryId: newEntry.id, dueAt: 10, direction: 'japanese', interval: 0 }
  const membership = { id: membershipRecordId('entry', 'folder'), entryId: 'entry', folderId: 'folder', position: 0 }
  const initial = await repo.read(scope, 'entries', all())
  check('Empty scope is revision null', initial.revision === null && initial.records.length === 0)
  check('Empty read has no cursor', initial.nextCursor === null)
  const create: RepositoryCommit<TestRecords> = { scope, expectedRevision: null, operationId: 'add', mutations: [
    { store: 'entries', kind: 'insert', record: newEntry },
    { store: 'cards', kind: 'insert', record: card },
    { store: 'cards', kind: 'insert', record: { ...card, id: 'other-card', position: 1, dueAt: 20 } },
    { store: 'folders', kind: 'insert', record: { id: 'folder', position: 0, parentId: 'root:custom', name: 'Test', createdAt: 1, updatedAt: 1 } },
    { store: 'folderMemberships', kind: 'insert', record: membership },
    { store: 'settings', kind: 'insert', record: { id: 'study', dailyLimits: { newCards: 10, reviewCards: null } } }
  ] }
  const receipt = await repo.commit(create)
  check('Commit returns non-null revision and operation ID', !!receipt.revision && receipt.operationId === 'add' && !receipt.replayed)
  const entry = await get('entry')
  check('Successful add persists entry', entry.records[0]?.label === '地理')
  check('Read includes matching committed revision', entry.revision === receipt.revision)
  check('Card reads omit unrelated history', !('history' in (await repo.read(scope, 'cards', keys(['card']))).records[0]))
  const cards = await repo.read(scope, 'cards', { kind: 'page', filter: { kind: 'byEntry', entryId: 'entry' }, limit: 10 }, entry.revision)
  check('Both recall cards returned for entry', cards.records.length === 2 && cards.revision === entry.revision)
  check('Stable positions survive record reads', cards.records.map(c => c.position).join() === '0,1')
  check('Membership persisted in same revision', (await repo.read(scope, 'folderMemberships', { kind: 'page', filter: { kind: 'byFolder', folderId: 'folder' }, limit: 10 }, entry.revision)).records[0]?.id === membership.id)
  check('Settings are scoped and read with the same revision', (await repo.read(scope, 'settings', keys(['study']), entry.revision)).records[0]?.dailyLimits?.newCards === 10)
  check('Keys retain request order', (await repo.read(scope, 'cards', keys(['other-card', 'card']))).records.map(c => c.id).join() === 'other-card,card')
  check('Membership key encoding avoids delimiter collisions', membershipRecordId('a|b','c') !== membershipRecordId('a','b|c'))
  check('Folder parent index works', (await repo.read(scope, 'folders', { kind: 'page', filter: { kind: 'byParent', parentId: 'root:custom' }, limit: 10 })).records.length === 1)
  check('Due query includes equality and excludes future', (await repo.read(scope, 'cards', { kind: 'page', filter: { kind: 'dueBy', at: 10 }, limit: 10 })).records.map(r => r.id).join() === 'card')
  check('Missing keys omitted', (await repo.read(scope, 'entries', keys(['missing', 'entry']))).records.length === 1)
  check('Feature isolated', (await repo.read(grammar, 'entries', all())).revision === null)
  check('Collection isolated', (await repo.read(another, 'entries', all())).revision === null)
  const grammarReceipt = await repo.commit({ ...create, scope: grammar })
  check('Same operation and record IDs allowed in other feature', !grammarReceipt.replayed)
  const otherReceipt = await repo.commit({ ...create, scope: another })
  check('Same operation and record IDs allowed in other collection', !otherReceipt.replayed)
  const replay = await repo.commit(create)
  check('Identical retry returns same receipt', replay.replayed && replay.revision === receipt.revision)
  check('Changed payload reusing ID is rejected', await rejects(() => repo.commit({ ...create, mutations: [{ store: 'entries', kind: 'insert', record: { ...newEntry, label: 'changed' } }] }), 'operation-id-reused'))
  check('Stale commit rejected', await rejects(() => repo.commit({ ...create, operationId: 'stale' }), 'conflict'))
  check('Stale consistent read rejected', await rejects(() => repo.read(scope, 'entries', all(), null), 'conflict'))
  check('Duplicate target rejected across mutation kinds', await rejects(() => repo.commit({ ...create, operationId: 'duplicate', expectedRevision: entry.revision, mutations: [{ store: 'entries', kind: 'replace', record: newEntry }, { store: 'entries', kind: 'delete', id: 'entry' }] }), 'invalid-request'))
  check('Empty mutation rejected', await rejects(() => repo.commit({ ...create, operationId: 'empty', mutations: [] }), 'invalid-request'))
  check('Blank operation ID rejected', await rejects(() => repo.commit({ ...create, operationId: ' ' }), 'invalid-request'))
  check('Duplicate key read rejected', await rejects(() => repo.read(scope, 'entries', keys(['entry', 'entry'])), 'invalid-request'))
  check('Invalid page limit rejected', await rejects(() => repo.read(scope, 'entries', all(MAX_REPOSITORY_PAGE_SIZE + 1)), 'invalid-request'))
  check('Invalid scope rejected', await rejects(() => repo.read({ ...scope, feature: '' }, 'entries', all()), 'invalid-request'))
  check('Invalid query time rejected', await rejects(() => repo.read(scope, 'cards', { kind: 'page', filter: { kind: 'dueBy', at: NaN }, limit: 1 }), 'invalid-request'))
  check('Invalid interval of history query rejected', await rejects(() => repo.read(scope, 'reviewHistory', { kind: 'page', filter: { kind: 'timeRange', fromInclusive: 3, toExclusive: 3 }, limit: 1 }), 'invalid-request'))
  check('Invalid membership key rejected', await rejects(() => repo.commit({ ...create, operationId: 'bad-membership', expectedRevision: entry.revision, mutations: [{ store: 'folderMemberships', kind: 'insert', record: { ...membership, id: 'wrong' } }] }), 'invalid-request'))
  check('Invalid logical order rejected', await rejects(() => repo.commit({ ...create, operationId: 'bad-position', expectedRevision: entry.revision, mutations: [{ store: 'entries', kind: 'replace', record: { ...newEntry, position: -1 } }] }), 'invalid-request'))
  const bad: RepositoryCommit<TestRecords> = { scope, expectedRevision: entry.revision, operationId: 'bad-batch', mutations: [
    { store: 'entries', kind: 'replace', record: { ...newEntry, label: 'not committed' } },
    { store: 'cards', kind: 'delete', id: 'missing' }
  ] }
  check('A later missing target rejects batch', await rejects(() => repo.commit(bad), 'not-found'))
  const afterFailure = await get('entry')
  check('Failed batch preserves earlier record and revision', afterFailure.records[0]?.label === newEntry.label && afterFailure.revision === entry.revision)
  check('Existing insert rejected', await rejects(() => repo.commit({ ...create, expectedRevision: entry.revision, operationId: 'bad-insert' }), 'already-exists'))
  const firstPage = await repo.read(scope, 'cards', all(1))
  check('Page is bounded and has continuation', firstPage.records.length === 1 && firstPage.nextCursor !== null)
  const continuation = { ...all(1), cursor: firstPage.nextCursor ?? undefined }
  check('Cursor requires revision', await rejects(() => repo.read(scope, 'cards', continuation), 'invalid-request'))
  const secondPage = await repo.read(scope, 'cards', continuation, firstPage.revision)
  check('Continuation has no duplicates and reaches end', secondPage.records.length === 1 && secondPage.records[0]?.id !== firstPage.records[0]?.id && secondPage.nextCursor === null)
  check('Cursor cannot be reused in different scope', await rejects(() => repo.read(grammar, 'cards', continuation, grammarReceipt.revision), 'invalid-request'))
  check('Cursor cannot be reused with other filter', await rejects(() => repo.read(scope, 'cards', { ...continuation, filter: { kind: 'dueBy', at: 20 } }, firstPage.revision), 'invalid-request'))
  check('Malformed cursor rejected', await rejects(() => repo.read(scope, 'cards', { ...continuation, cursor: 'invalid' }, firstPage.revision), 'invalid-request'))
  check('Cursor cannot be reused with another store', await rejects(() => repo.read(scope, 'entries', continuation, firstPage.revision), 'invalid-request'))

  const event: ReviewHistoryRecord = { id: 'review-z', cardId: 'card', sequence: 0, timestamp: 100, rating: 'good', mode: 'scheduled', intervalBefore: 0, intervalAfter: 1440, stageBefore: 'new', stageAfter: 'learning', schedulerId: 'sm2', schedulerVersion: 1 }
  check('Invalid history sequence rejected', await rejects(() => repo.commit({ scope, expectedRevision: entry.revision, operationId: 'bad-sequence', mutations: [{ store: 'reviewHistory', kind: 'insert', record: { ...event, sequence: -1 } }] }), 'invalid-request'))
  const rated: RepositoryCommit<TestRecords> = { scope, expectedRevision: entry.revision, operationId: 'rate', mutations: [
    { store: 'cards', kind: 'replace', record: { ...card, dueAt: 1000, interval: 1440 } },
    { store: 'reviewHistory', kind: 'insert', record: event },
    { store: 'dailyUsage', kind: 'insert', record: { id: '2026-12-21', newCards: 1, reviewCards: 0 } }
  ] }
  const rating = await repo.commit(rated)
  check('Rating modifies only target card', (await repo.read(scope, 'cards', keys(['card','other-card']))).records.map(c => c.dueAt).join() === '1000,20')
  check('Rating commits event and usage in same revision', (await repo.read(scope, 'reviewHistory', keys([event.id]), rating.revision)).records[0]?.rating === 'good' &&
    (await repo.read(scope, 'dailyUsage', keys(['2026-12-21']), rating.revision)).records[0]?.newCards === 1)
  check('Old cursor is stale after write', await rejects(() => repo.read(scope, 'cards', continuation, firstPage.revision), 'conflict'))
  check('Retry after later revision returns original receipt', (await repo.commit(create)).revision === receipt.revision)
  check('Retry of rating does not duplicate event', (await repo.commit(rated)).replayed && (await repo.read(scope, 'reviewHistory', all())).records.length === 1)
  const append = await repo.commit({ scope, expectedRevision: rating.revision, operationId: 'append', mutations: [
    { store: 'reviewHistory', kind: 'insert', record: { ...event, id: 'review-a', sequence: 1, intervalBefore: 1440, intervalAfter: 2880, stageBefore: 'review', stageAfter: 'review' } },
    { store: 'cards', kind: 'replace', record: { ...card, dueAt: 2000, interval: 2880 } },
    { store: 'dailyUsage', kind: 'replace', record: { id: '2026-12-21', newCards: 1, reviewCards: 1 } }
  ] })
  const byCard = await repo.read(scope, 'reviewHistory', { kind: 'page', filter: { kind: 'byCard', cardId: 'card' }, limit: 10 })
  check('History ordered by sequence, not ID at equal timestamps', byCard.records.map(r => r.id).join() === 'review-z,review-a')
  const historyOrder = { kind: 'page' as const, filter: { kind: 'byCardOrder' as const }, limit: 1 }
  const orderedFirst = await repo.read(scope, 'reviewHistory', historyOrder, append.revision)
  const orderedSecond = await repo.read(scope, 'reviewHistory', { ...historyOrder, cursor: orderedFirst.nextCursor! }, append.revision)
  check('Scope-wide history index preserves order across pages', orderedFirst.records[0]?.id === 'review-z' && orderedSecond.records[0]?.id === 'review-a' && orderedSecond.nextCursor === null)
  check('Scope-wide history cursor cannot be reused with card filter', await rejects(() => repo.read(scope, 'reviewHistory', { ...historyOrder, filter: { kind: 'byCard', cardId: 'card' }, cursor: orderedFirst.nextCursor! }, append.revision), 'invalid-request'))

  check('Time range uses exclusive upper bound', (await repo.read(scope, 'reviewHistory', { kind: 'page', filter: { kind: 'timeRange', fromInclusive: 0, toExclusive: 100 }, limit: 10 })).records.length === 0)
  check('Time range uses inclusive lower bound and ID tie-break', (await repo.read(scope, 'reviewHistory', { kind: 'page', filter: { kind: 'timeRange', fromInclusive: 100, toExclusive: 101 }, limit: 10 })).records.map(r => r.id).join() === 'review-a,review-z')
  const undo = await repo.commit({ scope, expectedRevision: append.revision, operationId: 'undo', mutations: [
    { store: 'cards', kind: 'replace', record: { ...card, dueAt: 1000, interval: 1440 } },
    { store: 'reviewHistory', kind: 'delete', id: 'review-a' },
    { store: 'dailyUsage', kind: 'replace', record: { id: '2026-12-21', newCards: 1, reviewCards: 0 } }
  ] })
  check('Undo restores state, removes target event and adjusts bucket', (await repo.read(scope, 'cards', keys(['card']), undo.revision)).records[0]?.interval === 1440 &&
    (await repo.read(scope, 'reviewHistory', all(), undo.revision)).records.map(r => r.id).join() === 'review-z' &&
    (await repo.read(scope, 'dailyUsage', keys(['2026-12-21']), undo.revision)).records[0]?.reviewCards === 0)
  const edit = (operationId: string, label: string): RepositoryCommit<TestRecords> => ({ scope, expectedRevision: undo.revision, operationId, mutations: [{ store: 'entries', kind: 'replace', record: { ...newEntry, label } }] })
  const results = await Promise.allSettled([repo.commit(edit('race-a','A')), repo.commit(edit('race-b','B'))])
  check('Concurrent same-revision commits have exactly one winner', results.filter(r => r.status === 'fulfilled').length === 1)
  check('Losing concurrent write reports conflict', results.some(r => r.status === 'rejected' && r.reason instanceof RepositoryError && r.reason.code === 'conflict'))
  const readBack = await get('entry')
  const mutable = readBack.records[0]
  const original = mutable.label
  mutable.label = 'mutated client object'
  check('Read records detached from persisted values', (await get('entry')).records[0]?.label === original)
  const edited = { ...newEntry, label: 'saved' }
  const final = await repo.commit({ scope, expectedRevision: readBack.revision, operationId: 'final-edit', mutations: [{ store: 'entries', kind: 'replace', record: edited }] })
  edited.label = 'mutated request object'
  check('Commit detaches caller record from stored record', (await get('entry')).records[0]?.label === 'saved')
  check('Other features untouched by review and edits', (await repo.read(grammar, 'entries', keys(['entry']))).records[0]?.label === newEntry.label &&
    (await repo.read(another, 'cards', all())).records.every(c => c.interval === 0))
  const legacy: ReviewHistoryRecord = { id: 'legacy', cardId: 'other-card', sequence: 0, timestamp: 1, rating: 'hard', mode: 'extra', intervalBefore: 0, intervalAfter: 10 }
  const legacyCommit = await repo.commit({ scope, expectedRevision: final.revision, operationId: 'legacy', mutations: [{ store: 'reviewHistory', kind: 'insert', record: legacy }] })
  const legacyRead = (await repo.read(scope, 'reviewHistory', keys(['legacy']), legacyCommit.revision)).records[0]
  check('Legacy event retains absence of optional scheduler and stage fields', !('schedulerId' in legacyRead) && !('stageBefore' in legacyRead) && legacyRead.mode === 'extra')
  check('Legacy event retains exact timestamp and intervals', legacyRead.timestamp === 1 && legacyRead.intervalBefore === 0 && legacyRead.intervalAfter === 10)
  const cleanup = await repo.commit({ scope, expectedRevision: legacyCommit.revision, operationId: 'delete', mutations: [
    { store: 'reviewHistory', kind: 'delete', id: 'review-z' },
    { store: 'reviewHistory', kind: 'delete', id: 'legacy' },
    { store: 'folderMemberships', kind: 'delete', id: membership.id },
    { store: 'cards', kind: 'delete', id: 'card' },
    { store: 'cards', kind: 'delete', id: 'other-card' },
    { store: 'entries', kind: 'delete', id: 'entry' }
  ] })
  check('Explicit delete batch removes related records', (await get('entry')).records.length === 0 &&
    (await repo.read(scope, 'cards', all(), cleanup.revision)).records.length === 0 &&
    (await repo.read(scope, 'reviewHistory', all(), cleanup.revision)).records.length === 0 &&
    (await repo.read(scope, 'folderMemberships', all(), cleanup.revision)).records.length === 0)
  check('Deletion does not null the scope revision', (await get('entry')).revision === cleanup.revision)
  return { passed, failed }
}

export async function runRepositoryContractTests() {
  return verifyRepositoryContract(createMemoryRepository<TestRecords>())
}
