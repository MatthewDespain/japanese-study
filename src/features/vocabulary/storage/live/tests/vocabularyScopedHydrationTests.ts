import { canonicalJson } from '../../../../../shared/storage/repository/indexeddb/requestDigest'
import { createMemoryRepository } from '../../../../../shared/storage/repository/tests/memoryRepository'
import type { AsyncStudyRepository, RepositoryCommit, RepositoryStore } from '../../../../../shared/storage/repository/contracts'
import { localReviewDay } from '../../../../../shared/study/scheduling/eligibility/dailyLimits'
import { createVocabularyFixture } from '../../../benchmarks/vocabularyFixture'
import { createCard } from '../../../flashcards/spacedRepetition'
import { planBulkDeletion, applyVocabularyDeletion } from '../../../library/utils/bulkVocabularyDeletion'
import { buildVocabularyFolderNodes } from '../../../folders/utils/vocabularyFolderMembership'
import { applyVocabularyReview, dailyReviewUsage, eligibleVocabularyReviews, previewVocabularyReview, vocabularyHistoryCount, vocabularySchedulingState } from '../../../study/review/vocabularyReview'
import { prepareVocabularyMigration, projectVocabularyRecords } from '../../migration/vocabularyMigration'
import type { VocabularyRepositoryRecords } from '../../migration/vocabularyMigration'
import { fixtureBackup } from '../../migration/tests/migrationFixture'
import { initializeVocabularyAuthority } from '../vocabularyAuthority'
import { exportRepositoryVocabularyBackup, exportVocabularySnapshotBackup } from '../currentVocabularyBackup'
import { readVocabularyRecords, VOCABULARY_SCOPE, VocabularyRepositorySession } from '../vocabularyRepositorySession'
import { readScopedVocabulary } from '../vocabularyScopedHydration'
import { prepareVocabularyRestore, restoreVocabularyBackup, RESTORE_CONFIRMATION } from '../vocabularyRecovery'
import type { VocabularyData } from '../../../types/vocab'

type Repo = AsyncStudyRepository<VocabularyRepositoryRecords>

export async function runVocabularyScopedHydrationTests(makeRepo: () => Promise<Repo> = async () => createMemoryRepository<VocabularyRepositoryRecords>()) {
  let passed = 0
  const failures: string[] = []
  const eq = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b)
  const check = (name: string, ok: boolean) => { if (ok) passed++; else { failures.push(name); console.error('FAIL: ' + name) } }
  async function rejects(action: () => unknown, text?: string) {
    try { await action(); return false } catch (error) { return !text || String(error).includes(text) }
  }
  const fixture = createVocabularyFixture({ size: 13, history: 25, seed: 42, historyDistribution: 'exact' })
  const now = fixture.now
  // Deliberately mix legacy and modern events, including a legacy extra before
  // the first scheduled review and a lifetime counter that differs from history.
  const cards = fixture.data.cards.map((card, i) => {
    if (i !== 0) return card
    const history = card.history.map(event => {
      const legacy = { ...event }
      delete legacy.stageBefore
      delete legacy.stageAfter
      return legacy
    })
    history.unshift({ ...history[0], id: 'legacy-extra-first', mode: 'extra' })
    return { ...card, scheduling: undefined, totalReviews: card.totalReviews + 3, history }
  })
  const day = localReviewDay(now)
  const fullData: VocabularyData = { ...fixture.data, cards, reviewDays: { [day]: { newCards: 2, reviewCards: 3 } } }
  const { values } = await fixtureBackup(fullData, fixture.folderData)
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
  const repo = await makeRepo()
  const reads: { store: RepositoryStore; kind: string; filter?: string; rows: number }[] = []
  const commits: RepositoryCommit<VocabularyRepositoryRecords>[] = []
  const observed: Repo = {
    async read(...args) {
      const result = await repo.read(...args)
      reads.push({ store: args[1], kind: args[2].kind, filter: args[2].kind === 'page' ? args[2].filter.kind : undefined, rows: result.records.length })
      return result
    },
    async commit(request) { commits.push(request); return repo.commit(request) }
  }
  // Activation remains fully verified. Reopening exercises the actual live path.
  await initializeVocabularyAuthority(repo, storage, true)
  const durable = await readVocabularyRecords(repo)
  const baseline = durable.snapshot.vocabulary
  const loaded = await readScopedVocabulary(observed)
  const scoped = loaded.snapshot.vocabulary
  const historyCount = baseline.cards.reduce((n, c) => n + c.history.length, 0)
  check('Fixture spans multiple bounded history pages', historyCount > 500)
  check('Scoped revision equals full revision', loaded.revision === durable.revision)
  check('Core records contain no history payloads', loaded.records.reviewHistory.length === 0)
  check('Published cards explicitly defer history', scoped.cards.every(c => c.history.length === 0 && !!c.historySummary))
  check('Exact counts independent of lifetime counters', scoped.cards.every((c, i) => vocabularyHistoryCount(c) === baseline.cards[i].history.length) && scoped.cards[0].totalReviews !== vocabularyHistoryCount(scoped.cards[0]))
  check('No retained history payloads after bounded summary pass', loaded.metrics.historyRows === historyCount && loaded.metrics.residentHistoryRows === 0 && loaded.metrics.maxHistoryPage === 500)
  check('Ordered index summary scan only', reads.filter(r => r.store === 'reviewHistory').every(r => r.filter === 'byCardOrder' && r.rows <= 500))
  check('Core domain fields are exact', eq(scoped.words, baseline.words) && eq(loaded.snapshot.folders, durable.snapshot.folders) && eq(scoped.reviewDays, baseline.reviewDays))
  check('Legacy and saved scheduler states exactly match full model', scoped.cards.every((c, i) => eq(vocabularySchedulingState(c), vocabularySchedulingState(baseline.cards[i]))))
  const times = [...new Set([now, now + 86400000, ...baseline.cards.flatMap(c => c.history.map(e => e.timestamp))])]
  check('Daily fallback matches every event day, explicit days and future day', times.every(t => eq(dailyReviewUsage(scoped, t), dailyReviewUsage(baseline, t))))
  check('Eligibility matches full model', times.every(t => eq(eligibleVocabularyReviews(scoped, t).map(c => c.id), eligibleVocabularyReviews(baseline, t).map(c => c.id))))
  check('Scoped projection cannot accidentally export empty histories', await rejects(() => projectVocabularyRecords(scoped, loaded.snapshot.folders), 'Complete history'))
  check('Scoped portable snapshot export rejected', await rejects(() => exportVocabularySnapshotBackup(loaded.snapshot), 'Complete history'))
  check('Hydration performs no writes', commits.length === 0 && (await readVocabularyRecords(repo)).revision === durable.revision)
  reads.length = 0
  const session = (await initializeVocabularyAuthority(observed, storage, false))!
  check('Authority opens scoped by default', session.current().vocabulary.cards.every(c => c.historySummary && !c.history.length))
  check('Normal reopening uses bounded scan, not full history reader', reads.filter(r => r.store === 'reviewHistory').every(r => r.filter === 'byCardOrder'))
  const current = () => session.current().vocabulary
  const first = current().cards[0]
  const fullFirst = baseline.cards[0]
  for (const rating of ['again','hard','good','easy'] as const) {
    const at = Math.max(now, first.dueAt)
    const fullPreview = previewVocabularyReview(baseline, first.id, at)
    const preview = previewVocabularyReview(current(), first.id, at)
    const expected = applyVocabularyReview(baseline, fullPreview, rating, at, 'scoped-' + rating)
    reads.length = 0
    const undo = await session.review(preview, rating, at, 'scoped-' + rating)
    check('Scoped rating parity: ' + rating, eq((await readVocabularyRecords(repo)).snapshot.vocabulary, expected.data))
    check('Rating reads one event key and appends exact sequence: ' + rating, reads.length === 1 && reads[0].kind === 'keys' && commits.at(-1)?.mutations.some(m => m.store === 'reviewHistory' && m.kind === 'insert' && m.record.sequence === fullFirst.history.length) === true)
    check('Undo holds only new event, no full arrays: ' + rating, !!undo.event && undo.before.history.length === 0 && undo.after.history.length === 0 && vocabularyHistoryCount(undo.after) === fullFirst.history.length + 1)
    reads.length = 0
    await session.undoReview(undo)
    check('Scoped undo exact and bounded: ' + rating, eq((await readVocabularyRecords(repo)).snapshot.vocabulary, baseline) && reads.length === 1 && reads[0].kind === 'keys')
  }
  const duplicate = fullFirst.history[0].id
  check('Duplicate history ID checked across cards without blocking', await rejects(() => session.review(previewVocabularyReview(current(), first.id, now), 'good', now, duplicate), 'Invalid review submission') && !session.getView().error)
  reads.length = 0
  const page = await session.readCardHistoryPage(first.id, 10)
  check('Per-card history loads only requested page', page.records.length === 10 && page.records.every(e => e.cardId === first.id) && reads.length === 1 && reads[0].filter === 'byCard')
  const second = await session.readCardHistoryPage(first.id, 10, page.nextCursor!)
  check('Lazy cursor continues exact sequence', second.records[0].sequence === 10 && current().cards[0].history.length === 0)
  reads.length = 0
  await session.updateCardMetadata(first.id, { type: 'flag', value: !first.flagged })
  check('Flag uses no history read and preserves count', reads.length === 0 && vocabularyHistoryCount(current().cards[0]) === fullFirst.history.length)
  check('Revision invalidates old history cursor', await rejects(() => session.readCardHistoryPage(first.id, 10, page.nextCursor!)))
  await session.updateCardMetadata(first.id, { type: 'reset', now })
  check('Reset retains all lifetime history', (await readVocabularyRecords(repo)).snapshot.vocabulary.cards[0].history.length === fullFirst.history.length && vocabularyHistoryCount(current().cards[0]) === fullFirst.history.length)
  reads.length = 0
  const addedWord = { ...current().words[0], id: 'scoped-new', japanese: '新規' }
  await session.run(() => session.setVocabulary({ ...current(), words: [...current().words, addedWord], cards: [...current().cards, createCard(addedWord.id, 'english-recall'), createCard(addedWord.id, 'japanese-recall')] }), Boolean)
  check('Library add reads no history and publishes new summaries', reads.length === 0 && current().cards.slice(-2).every(c => c.historySummary?.count === 0))
  const selection = [current().words[0].id]
  const folders = session.current().folders
  const plan = planBulkDeletion({ selectedIds: selection, words: current().words, cards: current().cards, nodes: buildVocabularyFolderNodes(folders.folders), memberships: folders.memberships })
  check('Deletion summary uses actual event counts despite unloaded arrays', plan.summary.reviewRecords === baseline.cards.filter(c => c.wordId === selection[0]).reduce((n,c) => n + c.history.length, 0))
  const beforeDelete = await readVocabularyRecords(repo)
  reads.length = 0
  await session.run(() => {
    session.setFolders({ ...folders, memberships: folders.memberships.filter(m => !selection.includes(m.wordId)) })
    return session.setVocabulary(applyVocabularyDeletion(current(), plan))
  }, Boolean)
  const afterDelete = await readVocabularyRecords(repo)
  check('Deletion reads only removed cards indexed history', reads.length === 2 && reads.every(r => r.filter === 'byCard') && reads.reduce((n,r) => n+r.rows,0) === plan.summary.reviewRecords)
  check('Deletion removes exact selected events and no survivor history', eq(afterDelete.records.reviewHistory, beforeDelete.records.reviewHistory.filter(e => !plan.cards.some(c => c.id === e.cardId))))
  check('Daily fallback after deletion matches full model', times.every(t => eq(dailyReviewUsage(current(), t), dailyReviewUsage(afterDelete.snapshot.vocabulary, t))))
  check('All retained records still unloaded', current().cards.every(c => c.history.length === 0 && c.historySummary))
  const exported = await exportRepositoryVocabularyBackup(repo)
  const backupPlan = await prepareVocabularyMigration(exported.backup)
  check('Portable backup includes every surviving event', backupPlan.counts.reviewHistory === afterDelete.records.reviewHistory.length)
  check('Portable backup strips runtime summary fields', backupPlan.records.cards.every(c => !('historySummary' in c)))
  const restore = await prepareVocabularyRestore(repo, storage, exported.backup)
  await restoreVocabularyBackup(repo, storage, exported.backup, restore, restore.safetyBackup, RESTORE_CONFIRMATION)
  check('Portable no-op recovery exact after scoped writes', eq(await readVocabularyRecords(repo), afterDelete))
  const reopened = (await initializeVocabularyAuthority(repo, storage, false))!
  check('Scoped reopen retains fresh count and schedule', reopened.current().vocabulary.cards.every((c,i) => vocabularyHistoryCount(c) === afterDelete.snapshot.vocabulary.cards[i].history.length && eq(vocabularySchedulingState(c), vocabularySchedulingState(afterDelete.snapshot.vocabulary.cards[i]))))
  const data = reopened.current().vocabulary
  const available = eligibleVocabularyReviews(data, now)[0]
  const pendingPreview = previewVocabularyReview(data, available.id, now)
  const stale = (await initializeVocabularyAuthority(repo, storage, false))!
  await reopened.review(pendingPreview, 'good', now, 'scoped-fresh')
  check('Stale revision fails during event read and blocks without publication', await rejects(() => stale.review(previewVocabularyReview(stale.current().vocabulary, available.id, now), 'good', now, 'scoped-stale'), 'revision') && !!stale.getView().error)
  const blockedLoad = await readScopedVocabulary(repo)
  const faulty: Repo = { read: (...args) => repo.read(...args), async commit() { throw new Error('quota') } }
  const blockedSession = new VocabularyRepositorySession(faulty, blockedLoad.revision, blockedLoad.snapshot, blockedLoad.records)
  const blockedBefore = blockedSession.current()
  const due = eligibleVocabularyReviews(blockedBefore.vocabulary, now)[0]
  check('Failed scoped commit preserves published summary', await rejects(() => blockedSession.review(previewVocabularyReview(blockedBefore.vocabulary, due.id, now), 'again', now, 'scoped-quota'), 'quota') && blockedSession.current() === blockedBefore && !!blockedSession.getView().error)
  const state = await readVocabularyRecords(repo)
  const event = state.records.reviewHistory[0]
  await repo.commit({ scope: VOCABULARY_SCOPE, expectedRevision: state.revision, operationId: crypto.randomUUID(), mutations: [{ store: 'reviewHistory', kind: 'replace', record: { ...event, sequence: 99999 } }] })
  check('Scoped startup rejects sequence gaps', await rejects(() => readScopedVocabulary(repo), 'sequence'))
  const corrupt = await repo.read(VOCABULARY_SCOPE, 'reviewHistory', { kind: 'keys', ids: [event.id] })
  await repo.commit({ scope: VOCABULARY_SCOPE, expectedRevision: corrupt.revision, operationId: crypto.randomUUID(), mutations: [{ store: 'reviewHistory', kind: 'replace', record: event }, { store: 'reviewHistory', kind: 'insert', record: { ...event, id: 'orphan-event', cardId: 'orphan', sequence: 0 } }] })
  check('Scoped startup rejects orphan events', await rejects(() => readScopedVocabulary(repo), 'Orphan'))
  return { passed, failed: failures.length, failures }
}
