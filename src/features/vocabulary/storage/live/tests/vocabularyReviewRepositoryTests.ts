import { canonicalJson } from '../../../../../shared/storage/repository/indexeddb/requestDigest'
import { createMemoryRepository } from '../../../../../shared/storage/repository/tests/memoryRepository'
import type { AsyncStudyRepository, RepositoryCommit } from '../../../../../shared/storage/repository/contracts'
import { localReviewDay } from '../../../../../shared/study/scheduling/eligibility/dailyLimits'
import type { VocabularyRepositoryRecords } from '../../migration/vocabularyMigration'
import { VOCABULARY_BACKUP_KEYS, prepareVocabularyMigration } from '../../migration/vocabularyMigration'
import { migrationFixture, fixtureBackup } from '../../migration/tests/migrationFixture'
import { initializeVocabularyAuthority as initializeAuthority } from '../vocabularyAuthority'
import { readVocabularyRecords, VocabularyRepositorySession, VOCABULARY_SCOPE } from '../vocabularyRepositorySession'
import { exportRepositoryVocabularyBackup } from '../currentVocabularyBackup'
import { applyVocabularyReview, dailyReviewUsage, previewVocabularyReview, undoVocabularyReview } from '../../../study/review/vocabularyReview'
import type { VocabularyData } from '../../../types/vocab'

type Repo = AsyncStudyRepository<VocabularyRepositoryRecords>
// Retain the complete-projection regression contract; scoped production coverage is separate.
const initializeVocabularyAuthority = (repo: Repo, storage: Parameters<typeof initializeAuthority>[1], activate: boolean) => initializeAuthority(repo, storage, activate, 'full')
type Commit = RepositoryCommit<VocabularyRepositoryRecords>
const NOW = 1797854401123
const DAY = localReviewDay(NOW)

export async function runVocabularyReviewRepositoryTests(makeRepo: () => Promise<Repo> = async () => createMemoryRepository<VocabularyRepositoryRecords>()) {
  let passed = 0
  const failures: string[] = []
  const equal = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b)
  function check(label: string, ok: boolean) { if (ok) passed++; else { failures.push(label); console.error(label) } }
  async function rejects(action: () => unknown, detail?: string) {
    try { await action(); return false } catch (error) { return !detail || String(error).includes(detail) }
  }
  async function setup(absentDays = false) {
    const fixture = migrationFixture()
    const vocabulary: VocabularyData = {
      ...fixture.vocabulary,
      cards: fixture.vocabulary.cards.map(card => ({ ...card, suspended: false })),
      reviewDays: absentDays ? undefined : { [DAY]: { newCards: 0, reviewCards: 1 } }
    }
    const { values } = await fixtureBackup(vocabulary, fixture.folders)
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
    const repo = await makeRepo()
    const commits: Commit[] = []
    let reads = 0
    const instrumented: Repo = {
      async read(...args) { reads++; return repo.read(...args) },
      async commit(request) { commits.push(request); return repo.commit(request) }
    }
    const session = (await initializeVocabularyAuthority(instrumented, storage, true))!
    commits.length = 0
    reads = 0
    return { repo, instrumented, session, storage, commits, reads: () => reads }
  }
  const { repo, session, storage, commits, reads } = await setup()
  const original = session.getView().snapshot
  const raw = VOCABULARY_BACKUP_KEYS.map(key => storage.getItem(key))
  const data = () => session.getView().snapshot.vocabulary
  const preview = (id: string, at = NOW) => previewVocabularyReview(data(), id, at)
  const expected = applyVocabularyReview(original.vocabulary, preview('card-a'), 'again', NOW, 'event-new')
  const undo = await session.review(preview('card-a'), 'again', NOW, 'event-new')
  check('One atomic review commit', commits.length === 1)
  check('Exactly one card, one event and one usage mutation', commits[0].mutations.length === 3 && commits[0].mutations.map(m => m.store).sort().join() === 'cards,dailyUsage,reviewHistory')
  check('No repository reads during review', reads() === 0)
  check('Review matches approved scheduler and history projection', equal(data(), expected.data) && equal(undo, expected.undo))
  check('New Again stays at one minute', data().cards[1].dueAt === NOW + 60000 && data().cards[1].interval === 1)
  check('Only affected card reference changes', data().cards[0] === original.vocabulary.cards[0] && data().words === original.vocabulary.words && session.getView().snapshot.folders === original.folders)
  check('Event has original per-card sequence and scheduled mode', commits[0].mutations.some(m => m.store === 'reviewHistory' && m.kind === 'insert' && m.record.cardId === 'card-a' && m.record.sequence === 0 && m.record.mode === 'scheduled'))
  check('No embedded history in card write', commits[0].mutations.some(m => m.store === 'cards' && m.kind === 'replace' && !('history' in m.record)))
  check('Daily counter increment persisted', (await readVocabularyRecords(repo)).snapshot.vocabulary.reviewDays?.[DAY].newCards === 1)
  const afterFirst = await readVocabularyRecords(repo)
  check('Reload projection exactly matches committed snapshot', equal(afterFirst.snapshot, session.getView().snapshot))
  check('Duplicate event ID from another card rejected', await rejects(() => session.review(preview('card-z'), 'good', NOW, 'event-new'), 'Invalid review submission') && commits.length === 1 && !session.getView().error)
  check('Future learning card cannot repeat early', await rejects(() => session.review(previewVocabularyReview(original.vocabulary, 'card-a', NOW), 'good', NOW, 'event-early')) && commits.length === 1)
  const learningAt = data().cards[1].dueAt
  const expectedLearning = applyVocabularyReview(data(), preview('card-a', learningAt), 'good', learningAt, 'event-learning')
  const learningUndo = await session.review(preview('card-a', learningAt), 'good', learningAt, 'event-learning')
  check('Learning review exact parity', equal(data(), expectedLearning.data))
  check('Learning step does not rewrite unchanged daily usage or settings', commits[1].mutations.length === 2 && commits[1].mutations.map(m => m.store).sort().join() === 'cards,reviewHistory')
  check('Learning step preserves daily allowance', data().reviewDays?.[DAY].newCards === 1)
  const beforeUndo = undoVocabularyReview(data(), learningUndo)
  await session.undoReview(learningUndo)
  check('Undo learning parity', equal(data(), beforeUndo))
  check('Undo learning only changes card and deletes exact event', commits[2].mutations.length === 2 && commits[2].mutations.some(m => m.store === 'reviewHistory' && m.kind === 'delete' && m.id === 'event-learning'))
  check('Duplicate undo rejected without blocking', await rejects(() => session.undoReview(learningUndo), 'no longer be undone') && !session.getView().error)
  await session.undoReview(undo)
  check('Undo new encounter restores original card and usage', equal(data(), original.vocabulary))
  check('Undo new encounter persists appropriate counter and event deletion', commits[3].mutations.length === 3 && commits[3].mutations.some(m => m.store === 'reviewHistory' && m.kind === 'delete' && m.id === 'event-new'))
  check('Undo durable after reload', equal((await readVocabularyRecords(repo)).snapshot, original))
  // Indexed query by card, with ties kept in sequence order rather than ID order.
  const page = await session.readCardHistoryPage('card-z', 1)
  check('Indexed query returns first same-timestamp event by sequence', page.records.length === 1 && page.records[0].id === 'review-z' && page.nextCursor !== null)
  const second = await session.readCardHistoryPage('card-z', 1, page.nextCursor!)
  check('Next page returns tied event and no other card', second.records.length === 1 && second.records[0].id === 'review-a' && second.nextCursor === null)
  check('Query rejects missing card and invalid limit', await rejects(() => session.readCardHistoryPage('unknown')) && await rejects(() => session.readCardHistoryPage('card-z', 0)))
  const matureBefore = data()
  const matureExpected = applyVocabularyReview(matureBefore, preview('card-z'), 'again', NOW, 'event-lapse')
  const matureUndo = await session.review(preview('card-z'), 'again', NOW, 'event-lapse')
  check('Mature Again preserves configured lapse behavior', equal(data(), matureExpected.data) && data().cards[0].scheduling?.stage === 'relearning' && data().cards[0].scheduling?.recoveryDays === matureExpected.data.cards[0].scheduling?.recoveryDays)
  check('Mature review increments review not new counter', data().reviewDays?.[DAY].reviewCards === 2 && data().reviewDays?.[DAY].newCards === 0)
  check('Old history cursor invalid after mutation', await rejects(() => session.readCardHistoryPage('card-z', 1, page.nextCursor!)))
  const historyWithLapse = await session.readCardHistoryPage('card-z', 10)
  check('History query includes appended event at next position, preserves legacy records', historyWithLapse.records.map(r => r.id).join() === 'review-z,review-a,event-lapse')
  await session.updateCardMetadata('card-a', { type: 'flag', value: false })
  check('Metadata only changes one card record', commits.at(-1)?.mutations.length === 1 && commits.at(-1)?.mutations[0].store === 'cards')
  await session.undoReview(matureUndo)
  check('Undo preserves intervening metadata on another card', data().cards[1].flagged === false && equal(data().cards[0], original.vocabulary.cards[0]))
  // Generic library transaction after targeted command exercises cached-record consistency.
  await session.run(() => {
    const before = session.current().vocabulary
    return session.setVocabulary({ ...before, words: before.words.map(w => ({ ...w, meaning: 'Edited after review' })) })
  }, Boolean)
  check('Generic library edit after review writes only the entry', commits.at(-1)?.mutations.length === 1 && commits.at(-1)?.mutations[0].store === 'entries')
  check('Mixed transaction paths retain parity', equal((await readVocabularyRecords(repo)).snapshot, session.getView().snapshot))
  const previewBeforeLimit = preview('card-a')
  await session.setDailyLimits({ newCards: 0, reviewCards: null })
  check('Daily limits write only settings', commits.at(-1)?.mutations.length === 1 && commits.at(-1)?.mutations[0].store === 'settings')
  const commitCount = commits.length
  check('Daily limit enforced again at submission without storage failure', await rejects(() => session.review(previewBeforeLimit, 'easy', NOW, 'limited'), 'daily limit') && commits.length === commitCount && !session.getView().error)
  check('Invalid limits fail without committing', await rejects(() => session.setDailyLimits({ newCards: -1, reviewCards: null })) && commits.length === commitCount)
  await session.setDailyLimits({ newCards: null, reviewCards: null })
  const stalePreview = preview('card-a')
  await session.updateCardMetadata('card-a', { type: 'suspend', value: true })
  check('Suspension after preview prevents persistence', await rejects(() => session.review(stalePreview, 'good', NOW, 'suspended')))
  await session.updateCardMetadata('card-a', { type: 'suspend', value: false })
  const rated = await session.review(preview('card-a'), 'easy', NOW, 'easy-review')
  check('Easy new card gets three days', data().cards[1].interval === 3 * 1440)
  const historyCount = data().cards[1].history.length
  const usageBeforeReset = data().reviewDays?.[DAY]
  await session.updateCardMetadata('card-a', { type: 'reset', now: NOW + 1000 })
  check('Reset preserves lifetime review history and daily usage', data().cards[1].history.length === historyCount && equal(data().reviewDays?.[DAY], usageBeforeReset) && commits.at(-1)?.mutations.length === 1)
  check('Reset invalidates older review undo', await rejects(() => session.undoReview(rated), 'no longer be undone'))
  check('Legacy keys untouched throughout study operations', equal(raw, VOCABULARY_BACKUP_KEYS.map(key => storage.getItem(key))))
  const backup = await exportRepositoryVocabularyBackup(repo)
  const backupPlan = await prepareVocabularyMigration(backup.backup)
  check('Export contains compact logical history and settings after mixed operations', backupPlan.counts.reviewHistory === 3 && backupPlan.records.settings[0].dailyLimits?.newCards === null)
  // Legacy usage fallback: first review materializes only today's usage, preserving
  // legacy inference (including extra reviews excluded) and exact undo semantics.
  const legacy = await setup(true)
  const legacyBefore = legacy.session.getView().snapshot.vocabulary
  const inferred = dailyReviewUsage(legacyBefore, NOW)
  check('Legacy daily inference includes scheduled and excludes extra', inferred.reviewCards === 1 && inferred.newCards === 0)
  const legacyPreview = previewVocabularyReview(legacyBefore, 'card-a', NOW)
  const legacyUndo = await legacy.session.review(legacyPreview, 'hard', NOW, 'legacy-first')
  check('First review creates usage row and presence setting atomically', legacy.commits[0].mutations.length === 4 && legacy.commits[0].mutations.some(m => m.store === 'dailyUsage' && m.kind === 'insert') && legacy.commits[0].mutations.some(m => m.store === 'settings' && m.kind === 'replace' && m.record.reviewDaysPresent))
  check('New Hard uses approved ten minutes', legacy.session.getView().snapshot.vocabulary.cards[1].interval === 10)
  check('Inferred usage plus current review persisted', equal((await readVocabularyRecords(legacy.repo)).snapshot.vocabulary.reviewDays?.[DAY], { newCards: 1, reviewCards: 1 }))
  await legacy.session.undoReview(legacyUndo)
  check('Legacy undo retains explicit inferred baseline counters', equal((await readVocabularyRecords(legacy.repo)).snapshot.vocabulary.reviewDays?.[DAY], inferred))
  // A fresh calendar day creates exactly one usage row, no other day rewritten.
  const midnight = new Date(NOW); midnight.setDate(midnight.getDate()+1); midnight.setHours(0, 0, 0, 0)
  const nextDay = midnight.getTime()
  const nextUndo = await legacy.session.review(previewVocabularyReview(legacy.session.getView().snapshot.vocabulary, 'card-a', nextDay), 'good', nextDay, 'next-day')
  check('New day creates independent usage counter', nextUndo.day !== DAY && legacy.commits.at(-1)?.mutations.some(m => m.store === 'dailyUsage' && m.kind === 'insert' && m.record.id === nextUndo.day) === true && equal(legacy.session.getView().snapshot.vocabulary.reviewDays?.[DAY], inferred))
  check('Good new card gets approved one day', legacy.session.getView().snapshot.vocabulary.cards[1].interval === 1440)
  // Stale tab and concurrent failures must not publish or duplicate a review.
  const failure = await setup()
  const stale = (await initializeVocabularyAuthority(failure.repo, failure.storage, false))!
  const staleBefore = stale.getView().snapshot
  const fresh = failure.session
  await fresh.review(previewVocabularyReview(fresh.current().vocabulary, 'card-a', NOW), 'good', NOW, 'fresh-review')
  check('Stale tab review rejected by revision precondition', await rejects(() => stale.review(previewVocabularyReview(staleBefore.vocabulary, 'card-a', NOW), 'easy', NOW, 'stale-review'), 'revision') && stale.getView().snapshot === staleBefore && !!stale.getView().error)
  check('Stale tab did not add history', (await readVocabularyRecords(failure.repo)).records.reviewHistory.length === 3)
  const failed = (await initializeVocabularyAuthority({ ...failure.repo, async commit() { throw new Error('quota') } }, failure.storage, false))!
  const failedBefore = failed.getView().snapshot
  check('Quota rejection never publishes card or history changes', await rejects(() => failed.review(previewVocabularyReview(failedBefore.vocabulary, 'card-z', NOW), 'hard', NOW, 'quota-review'), 'quota') && failed.getView().snapshot === failedBefore && !!failed.getView().error)
  check('Failed transaction durable snapshot unchanged', equal((await readVocabularyRecords(failure.repo)).snapshot, failedBefore))
  const unknown = (await initializeVocabularyAuthority({ ...failure.repo, async commit(request) { await failure.repo.commit(request); throw new Error('unknown outcome') } }, failure.storage, false))!
  const unknownBefore = unknown.getView().snapshot
  check('Unknown outcome blocks without optimistic publication', await rejects(() => unknown.review(previewVocabularyReview(unknownBefore.vocabulary, 'card-z', NOW), 'hard', NOW, 'unknown-review'), 'unknown outcome') && unknown.getView().snapshot === unknownBefore && !!unknown.getView().error)
  check('Reload sees committed unknown outcome exactly once', (await readVocabularyRecords(failure.repo)).records.reviewHistory.filter(e => e.id === 'unknown-review').length === 1)
  check('Blocked session cannot blindly retry', await rejects(() => unknown.review(previewVocabularyReview(unknownBefore.vocabulary, 'card-z', NOW), 'hard', NOW, 'new-id'), 'blocked'))
  const deferred = await setup()
  let release!: () => void
  const wait = new Promise<void>(resolve => { release = resolve })
  const delayed = (await initializeVocabularyAuthority({ ...deferred.repo, async commit(request) { await wait; return deferred.repo.commit(request) } }, deferred.storage, false))!
  const delayedBefore = delayed.getView().snapshot
  const ongoing = delayed.review(previewVocabularyReview(delayedBefore.vocabulary, 'card-a', NOW), 'again', NOW, 'delayed-review')
  check('Pending review does not publish before receipt', delayed.getView().pending && delayed.getView().snapshot === delayedBefore)
  check('Concurrent generic and targeted commands rejected', await rejects(() => delayed.run(() => true, Boolean), 'already') && await rejects(() => delayed.setDailyLimits({ newCards: 0, reviewCards: 0 }), 'already'))
  release()
  await ongoing
  check('Confirmed receipt publishes and clears pending', !delayed.getView().pending && delayed.getView().snapshot.vocabulary.cards[1].history.length === 1)
  // Prove an unrelated history is not touched even when it exists in the snapshot.
  const guarded = await setup()
  const loaded = await readVocabularyRecords(guarded.repo)
  let unrelatedAccess = 0
  const unrelated = loaded.snapshot.vocabulary.cards[0]
  const guardedCard = { ...unrelated, get history() { unrelatedAccess++; return unrelated.history } }
  const guardedSession = new VocabularyRepositorySession(guarded.repo, loaded.revision, { ...loaded.snapshot, vocabulary: { ...loaded.snapshot.vocabulary, cards: [guardedCard, loaded.snapshot.vocabulary.cards[1]] } }, loaded.records)
  const guardedUndo = await guardedSession.review(previewVocabularyReview(guardedSession.current().vocabulary, 'card-a', NOW), 'good', NOW, 'guarded-review')
  await guardedSession.undoReview(guardedUndo)
  check('Incremental review and undo never access unrelated history when usage exists', unrelatedAccess === 0)
  // Native record APIs observe the expected durable scope.
  check('Only local vocabulary scope updated', (await guarded.repo.read({ ...VOCABULARY_SCOPE, collectionId: 'other' }, 'reviewHistory', { kind: 'page', filter: { kind: 'all' }, limit: 1 })).revision === null)
  return { passed, failed: failures.length, failures }
}
