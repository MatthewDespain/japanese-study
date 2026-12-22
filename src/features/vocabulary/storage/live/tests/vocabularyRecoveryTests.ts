import { canonicalJson } from '../../../../../shared/storage/repository/indexeddb/requestDigest'
import { createMemoryRepository } from '../../../../../shared/storage/repository/tests/memoryRepository'
import type { AsyncStudyRepository } from '../../../../../shared/storage/repository/contracts'
import { migrationFixture, fixtureBackup } from '../../migration/tests/migrationFixture'
import { VOCABULARY_BACKUP_KEYS, prepareVocabularyMigration } from '../../migration/vocabularyMigration'
import type { VocabularyRepositoryRecords } from '../../migration/vocabularyMigration'
import { stagePlan, verifyVocabularyPlan } from '../../migration/stageVocabularyMigration'
import { initializeVocabularyAuthority as initializeAuthority, readAuthority, VOCABULARY_AUTHORITY_KEY } from '../vocabularyAuthority'
import { readVocabularyRecords, VOCABULARY_SCOPE } from '../vocabularyRepositorySession'
import { exportRepositoryVocabularyBackup } from '../currentVocabularyBackup'
import { prepareVocabularyRestore, restoreVocabularyBackup, RESTORE_CONFIRMATION } from '../vocabularyRecovery'
import { previewVocabularyReview } from '../../../study/review/vocabularyReview'

type Repo = AsyncStudyRepository<VocabularyRepositoryRecords>
// Retain the complete-projection regression contract; scoped production coverage is separate.
const initializeVocabularyAuthority = (repo: Repo, storage: Parameters<typeof initializeAuthority>[1], activate: boolean) => initializeAuthority(repo, storage, activate, 'full')
const NOW = 1797854401123
export async function runVocabularyRecoveryTests(makeRepo: () => Promise<Repo> = async () => createMemoryRepository<VocabularyRepositoryRecords>()) {
  let passed = 0
  const failures: string[] = []
  const equal = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b)
  function check(label: string, ok: boolean) { if (ok) passed++; else { failures.push(label); console.error(label) } }
  async function rejects(action: () => unknown, detail?: string) {
    try { await action(); return false } catch (error) { return !detail || String(error).includes(detail) }
  }
  function storageFor(values = new Map<string, string>()) {
    return { values, getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
  }
  const fixture = migrationFixture()
  const initial = await fixtureBackup({ ...fixture.vocabulary, cards: fixture.vocabulary.cards.map(c => ({ ...c, suspended: false })) }, fixture.folders)
  const source = initial.backup
  const target = (await fixtureBackup({ ...fixture.vocabulary, words: [], cards: [], reviewDays: {} }, { ...fixture.folders, folders: [], memberships: [] })).backup
  const plan = await prepareVocabularyMigration(target)
  async function setup() {
    const repo = await makeRepo()
    const storage = storageFor(new Map(initial.values))
    const session = (await initializeVocabularyAuthority(repo, storage, true))!
    return { repo, storage, session }
  }
  const { repo, storage, session } = await setup()
  const before = await readVocabularyRecords(repo)
  const raw = [...storage.values]
  const other = { ...VOCABULARY_SCOPE, collectionId: 'other-recovery-test' }
  await stagePlan(repo, await prepareVocabularyMigration(source), other)
  const otherBefore = await repo.read(other, 'entries', { kind: 'page', filter: { kind: 'all' }, limit: 20 })
  const preview = await prepareVocabularyRestore(repo, storage, target)
  check('Active replacement planned', preview.mode === 'replace' && preview.changes > 0)
  check('Preview source counts exact', equal(preview.sourceCounts, plan.counts))
  check('Preview includes current counts and history', preview.currentCounts?.reviewHistory === 2)
  check('Preview includes pinned revision', preview.expectedRevision === before.revision)
  check('Preview is read-only', equal(await readVocabularyRecords(repo), before) && equal([...storage.values], raw))
  check('Safety backup encodes current projection', equal((await prepareVocabularyMigration(preview.safetyBackup)).records, (await prepareVocabularyMigration((await exportRepositoryVocabularyBackup(repo)).backup)).records))
  const run = (confirmation = RESTORE_CONFIRMATION, safety: unknown = preview.safetyBackup, value: unknown = target) => restoreVocabularyBackup(repo, storage, value, preview, safety, confirmation)
  check('Wrong confirmation refused', await rejects(() => run('restore'), 'confirmation'))
  check('Missing saved safety refused', await rejects(() => run(RESTORE_CONFIRMATION, null), 'reselect'))
  check('Wrong safety refused', await rejects(() => run(RESTORE_CONFIRMATION, target), 'does not match'))
  check('Different source refused', await rejects(() => run(RESTORE_CONFIRMATION, preview.safetyBackup, source), 'source changed'))
  check('Invalid source checksum refused', await rejects(() => prepareVocabularyRestore(repo, storage, { ...target, sha256: '0'.repeat(64) })))
  check('Rejected attempts leave exact data', equal(await readVocabularyRecords(repo), before))
  const undo = await session.review(previewVocabularyReview(session.current().vocabulary, 'card-a', NOW), 'again', NOW, 'test-recovery-review')
  const postReview = await readVocabularyRecords(repo)
  check('Stale preview rejected after new rating', await rejects(() => run(), 'changed'))
  check('New rating retained after rejection', equal(await readVocabularyRecords(repo), postReview))
  const ready = await prepareVocabularyRestore(repo, storage, target)
  const wrapped: Repo = {
    read: (...args) => repo.read(...args),
    commit: request => repo.commit({ ...request, mutations: [...request.mutations, { store: 'entries', kind: 'delete', id: 'nonexistent' }] })
  }
  check('Failed mutation aborts restore transaction', await rejects(() => restoreVocabularyBackup(wrapped, storage, target, ready, ready.safetyBackup, RESTORE_CONFIRMATION)))
  check('Failed transaction rolls back all stores and revision', equal(await readVocabularyRecords(repo), postReview))
  check('Failed transaction leaves marker and legacy bytes', equal([...storage.values], raw))
  const report = await restoreVocabularyBackup(repo, storage, target, ready, ready.safetyBackup, RESTORE_CONFIRMATION)
  check('Replacement changes revision', report.revision !== postReview.revision && report.mutations === ready.changes)
  await verifyVocabularyPlan(repo, plan, VOCABULARY_SCOPE, report.revision)
  check('All stores exact after replacement', true)
  check('Other collection untouched', equal(await repo.read(other, 'entries', { kind: 'page', filter: { kind: 'all' }, limit: 20 }), otherBefore))
  check('Legacy and active marker untouched', equal([...storage.values], raw))
  check('Stale session undo rejected', await rejects(() => session.undoReview(undo)))
  const reopened = (await initializeVocabularyAuthority(repo, storage, false))!
  check('Reload sees replacement', reopened.current().vocabulary.words.length === 0 && reopened.current().vocabulary.cards.length === 0)
  const noop = await prepareVocabularyRestore(repo, storage, target)
  check('Identical backup is a no-op', noop.changes === 0)
  check('No-op still requires safety file', await rejects(() => restoreVocabularyBackup(repo, storage, target, noop, null, RESTORE_CONFIRMATION)))
  check('No-op retains revision', (await restoreVocabularyBackup(repo, storage, target, noop, noop.safetyBackup, RESTORE_CONFIRMATION)).revision === report.revision)
  const restoreOld = await prepareVocabularyRestore(repo, storage, ready.safetyBackup)
  await restoreVocabularyBackup(repo, storage, ready.safetyBackup, restoreOld, restoreOld.safetyBackup, RESTORE_CONFIRMATION)
  check('Safety backup restores exact prior snapshot including review history', equal((await readVocabularyRecords(repo)).snapshot, postReview.snapshot))
  const resumedSession = (await initializeVocabularyAuthority(repo, storage, false))!
  const at = resumedSession.current().vocabulary.cards.find(card => card.id === 'card-a')!.dueAt
  await resumedSession.review(previewVocabularyReview(resumedSession.current().vocabulary, 'card-a', at), 'good', at, 'after-restore')
  check('Scheduler continues after restore', (await readVocabularyRecords(repo)).snapshot.vocabulary.cards.some(card => card.history?.some(event => event.id === 'after-restore')))

  const freshRepo = await makeRepo()
  const freshStorage = storageFor()
  const fresh = await prepareVocabularyRestore(freshRepo, freshStorage, source)
  check('Fresh origin identified', fresh.mode === 'fresh' && fresh.safetyBackup === null)
  check('Fresh preview does not publish marker', freshStorage.values.size === 0)
  check('Fresh restore rejects unconfirmed action', await rejects(() => restoreVocabularyBackup(freshRepo, freshStorage, source, fresh, null, '')))
  const firstReport = await restoreVocabularyBackup(freshRepo, freshStorage, source, fresh, null, RESTORE_CONFIRMATION)
  check('Fresh restore activates authority', readAuthority(freshStorage)?.state === 'active')
  check('Fresh restore leaves legacy keys absent', VOCABULARY_BACKUP_KEYS.every(key => freshStorage.getItem(key) === null))
  await verifyVocabularyPlan(freshRepo, await prepareVocabularyMigration(source), VOCABULARY_SCOPE, firstReport.revision)
  check('Fresh restore exact and reopens', !!await initializeVocabularyAuthority(freshRepo, freshStorage, false))

  const missingRepo = await makeRepo()
  const missing = await prepareVocabularyRestore(missingRepo, storage, source)
  check('Missing active database identified', missing.mode === 'recover-missing')
  check('Missing active database blocks normal startup', await rejects(() => initializeVocabularyAuthority(missingRepo, storage, false)))
  await restoreVocabularyBackup(missingRepo, storage, source, missing, null, RESTORE_CONFIRMATION)
  check('Missing database restored without modifying legacy or marker', equal([...storage.values], raw) && !!await initializeVocabularyAuthority(missingRepo, storage, false))

  const interrupted = await makeRepo()
  const journal = storageFor()
  const start = await prepareVocabularyRestore(interrupted, journal, source)
  const failBefore: Repo = { read: (...args) => interrupted.read(...args), commit: async () => { throw new Error('simulated interruption') } }
  check('Interrupted commit reported', await rejects(() => restoreVocabularyBackup(failBefore, journal, source, start, null, RESTORE_CONFIRMATION), 'simulated interruption'))
  check('Journal remains pending after interruption', readAuthority(journal)?.state === 'restoring')
  check('Startup blocks unfinished restore', await rejects(() => initializeVocabularyAuthority(interrupted, journal, false), 'pending'))
  check('Different backup cannot resume journal', await rejects(() => prepareVocabularyRestore(interrupted, journal, target), 'exact original'))
  const resume = await prepareVocabularyRestore(interrupted, journal, source)
  check('Resume mode detected', resume.mode === 'resume')
  const failPublication = { ...journal, setItem: (key: string, value: string) => {
    if (JSON.parse(value).state === 'active') throw new Error('publication interrupted')
    journal.setItem(key, value)
  } }
  check('Interrupted publication reported', await rejects(() => restoreVocabularyBackup(interrupted, failPublication, source, resume, null, RESTORE_CONFIRMATION), 'publication interrupted'))
  const committed = await readVocabularyRecords(interrupted)
  check('Committed data exists with pending journal', readAuthority(journal)?.state === 'restoring' && committed.snapshot.vocabulary.words.length === 1)
  const resumeAgain = await prepareVocabularyRestore(interrupted, journal, source)
  const resumed = await restoreVocabularyBackup(interrupted, journal, source, resumeAgain, null, RESTORE_CONFIRMATION)
  check('Receipt replays without second write', resumed.revision === committed.revision && resumed.mutations === 0)
  check('Journal publishes active only after exact verification', readAuthority(journal)?.state === 'active' && equal(await readVocabularyRecords(interrupted), committed))

  check('Initialized database without marker rejected', await rejects(() => prepareVocabularyRestore(repo, storageFor(), target), 'without an authority marker'))
  check('Malformed marker rejected', await rejects(() => prepareVocabularyRestore(repo, storageFor(new Map([[VOCABULARY_AUTHORITY_KEY, '{}']])), target)))
  const awaitableEmpty = await makeRepo()
  check('Unactivated legacy data protected', await rejects(() => prepareVocabularyRestore(awaitableEmpty, storageFor(new Map(initial.values)), target), 'Legacy data exists'))
  const altered = storageFor(new Map(storage.values))
  altered.setItem(VOCABULARY_BACKUP_KEYS[0], 'changed legacy bytes')
  check('Changed retained legacy rejected', await rejects(() => prepareVocabularyRestore(repo, altered, target), 'Retained legacy'))
  const pending = storageFor(new Map(storage.values))
  pending.setItem(VOCABULARY_AUTHORITY_KEY, JSON.stringify({ ...readAuthority(storage), state: 'pending' }))
  check('Pending migration protected', await rejects(() => prepareVocabularyRestore(repo, pending, target), 'pending'))
  const uncertain = await prepareVocabularyRestore(repo, storage, target)
  const failAfter: Repo = { read: (...args) => repo.read(...args), commit: async request => {
    await repo.commit(request)
    throw new Error('receipt lost')
  } }
  check('Unknown transaction outcome reported', await rejects(() => restoreVocabularyBackup(failAfter, storage, target, uncertain, uncertain.safetyBackup, RESTORE_CONFIRMATION), 'receipt lost'))
  const actual = await readVocabularyRecords(repo)
  check('Unknown outcome not automatically rolled back', actual.snapshot.vocabulary.words.length === 0 && actual.revision !== uncertain.expectedRevision)
  check('Old preview cannot retry after unknown commit', await rejects(() => restoreVocabularyBackup(repo, storage, target, uncertain, uncertain.safetyBackup, RESTORE_CONFIRMATION), 'changed'))
  check('New preview observes committed outcome', (await prepareVocabularyRestore(repo, storage, target)).changes === 0)
  const race = await setup()
  const racePreview = await prepareVocabularyRestore(race.repo, race.storage, target)
  const competing: Repo = {
    read: (...args) => race.repo.read(...args),
    commit: async request => {
      await race.session.updateCardMetadata('card-a', { type: 'flag', value: false })
      return race.repo.commit(request)
    }
  }
  check('Competing writer invalidates restore CAS', await rejects(() => restoreVocabularyBackup(competing, race.storage, target, racePreview, racePreview.safetyBackup, RESTORE_CONFIRMATION)))
  check('Competing writer preserved without replacement', equal((await readVocabularyRecords(race.repo)).snapshot, race.session.current()))
  const sparse = await setup()
  const dense = await readVocabularyRecords(sparse.repo)
  await sparse.repo.commit({scope:VOCABULARY_SCOPE,expectedRevision:dense.revision,operationId:'sparse-fixture',mutations:[
    ...dense.records.entries.map(record=>({store:'entries' as const,kind:'replace' as const,record:{...record,position:record.position*3+2}})),
    ...dense.records.cards.map(record=>({store:'cards' as const,kind:'replace' as const,record:{...record,position:record.position*3+2}})),
    ...dense.records.folders.map(record=>({store:'folders' as const,kind:'replace' as const,record:{...record,position:record.position*3+2}})),
    ...dense.records.folderMemberships.map(record=>({store:'folderMemberships' as const,kind:'replace' as const,record:{...record,position:record.position*3+2}}))
  ]})
  const gap = await readVocabularyRecords(sparse.repo)
  check('Sparse database retains exact domain content',equal(gap.snapshot,dense.snapshot))
  const sparseBackup=(await exportRepositoryVocabularyBackup(sparse.repo)).backup
  const same=await prepareVocabularyRestore(sparse.repo,sparse.storage,sparseBackup)
  check('Portable backup of sparse database previews zero mutations',same.changes===0)
  const sameResult=await restoreVocabularyBackup(sparse.repo,sparse.storage,sparseBackup,same,same.safetyBackup,RESTORE_CONFIRMATION)
  check('No-op portable restore preserves physical labels and revision',sameResult.mutations===0&&equal(await readVocabularyRecords(sparse.repo),gap))
  const sparseReplace=await prepareVocabularyRestore(sparse.repo,sparse.storage,target)
  const drop=await restoreVocabularyBackup(sparse.repo,sparse.storage,target,sparseReplace,sparseReplace.safetyBackup,RESTORE_CONFIRMATION)
  check('Sparse safety backup authorizes exact replacement',drop.mutations===sparseReplace.changes&&(await readVocabularyRecords(sparse.repo)).snapshot.vocabulary.words.length===0)
  const sparseRestore=await prepareVocabularyRestore(sparse.repo,sparse.storage,sparseBackup)
  await restoreVocabularyBackup(sparse.repo,sparse.storage,sparseBackup,sparseRestore,sparseRestore.safetyBackup,RESTORE_CONFIRMATION)
  check('Portable recovery preserves order and all study history after sparse restore',equal((await readVocabularyRecords(sparse.repo)).snapshot,gap.snapshot))
  const corrupt = await setup()
  const corruptBefore = await readVocabularyRecords(corrupt.repo)
  await corrupt.repo.commit({ scope: VOCABULARY_SCOPE, expectedRevision: corruptBefore.revision, operationId: 'corrupt-fixture', mutations: [{ store: 'settings', kind: 'delete', id: 'study' }] })
  check('Unreadable initialized data is not overwritten', await rejects(() => prepareVocabularyRestore(corrupt.repo, corrupt.storage, target), 'Invalid vocabulary settings'))
  check('Corrupt fixture remains unchanged by preview', (await corrupt.repo.read(VOCABULARY_SCOPE, 'settings', { kind: 'keys', ids: ['study'] })).records.length === 0)
  return { passed, failed: failures.length, failures }
}
