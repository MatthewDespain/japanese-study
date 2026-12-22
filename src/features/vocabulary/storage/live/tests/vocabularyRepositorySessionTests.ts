import { canonicalJson } from '../../../../../shared/storage/repository/indexeddb/requestDigest'
import { createMemoryRepository } from '../../../../../shared/storage/repository/tests/memoryRepository'
import type { AsyncStudyRepository, RepositoryCommit } from '../../../../../shared/storage/repository/contracts'
import type { VocabularyRepositoryRecords } from '../../migration/vocabularyMigration'
import { VOCABULARY_BACKUP_KEYS, prepareVocabularyMigration } from '../../migration/vocabularyMigration'
import { migrationFixture, fixtureBackup } from '../../migration/tests/migrationFixture'
import { initializeVocabularyAuthority as initializeAuthority, readAuthority, VOCABULARY_AUTHORITY_KEY } from '../vocabularyAuthority'
import { readVocabularyRecords, VOCABULARY_SCOPE } from '../vocabularyRepositorySession'
import { exportRepositoryVocabularyBackup } from '../currentVocabularyBackup'
import { assertLegacyVocabularyWritable } from '../authorityKey'
import { createCard } from '../../../flashcards/spacedRepetition'

type Repo = AsyncStudyRepository<VocabularyRepositoryRecords>
// Retain the complete-projection regression contract; scoped production coverage is separate.
const initializeVocabularyAuthority = (repo: Repo, storage: Parameters<typeof initializeAuthority>[1], activate: boolean) => initializeAuthority(repo, storage, activate, 'full')
export async function runVocabularyRepositorySessionTests(makeRepo: () => Promise<Repo> = async () => createMemoryRepository<VocabularyRepositoryRecords>()) {
  let passed = 0
  const failures: string[] = []
  function check(label: string, okay: boolean) { if (okay) passed++; else { failures.push(label); console.error(label) } }
  const eq = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b)
  async function rejects(action: () => unknown, fragment?: string) {
    try { await action(); return false } catch (error) { return !fragment || String(error).includes(fragment) }
  }
  async function setup() {
    const { vocabulary, folders } = migrationFixture()
    const { values } = await fixtureBackup(vocabulary, folders)
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
    return { repo: await makeRepo(), storage, values, vocabulary, folders }
  }
  const { repo, storage, values, vocabulary, folders } = await setup()
  const original = VOCABULARY_BACKUP_KEYS.map(key => storage.getItem(key))
  check('Legacy write fence allows unactivated source', !await rejects(() => assertLegacyVocabularyWritable(storage)))
  check('No automatic activation', await initializeVocabularyAuthority(repo, storage, false) === null && !readAuthority(storage))
  check('No domain writes before activation', (await repo.read(VOCABULARY_SCOPE, 'settings', { kind: 'keys', ids: ['study'] })).revision === null)
  const session = (await initializeVocabularyAuthority(repo, storage, true))!
  check('Legacy write fence rejects active authority', await rejects(() => assertLegacyVocabularyWritable(storage), 'fenced'))
  check('Authority marked active after verified migration', readAuthority(storage)?.state === 'active')
  check('Exact migration snapshot', eq(session.getView().snapshot, { vocabulary, folders }))
  check('Legacy bytes untouched', eq(original, VOCABULARY_BACKUP_KEYS.map(key => storage.getItem(key))))
  check('Mutation outside transaction rejected', !session.setVocabulary({ ...vocabulary, words: [] }) && !session.setFolders({ ...folders, memberships: [] }))
  const old = session.getView().snapshot
  const noOp = await session.run(() => true, Boolean)
  check('No-op stays at original snapshot', noOp && session.getView().snapshot === old)
  const firstRevision = (await readVocabularyRecords(repo)).revision
  await session.run(() => {
    session.setVocabulary({ ...vocabulary, words: [{ ...vocabulary.words[0], meaning: 'Edited' }] })
    return false
  }, Boolean)
  check('False domain result discards draft', session.getView().snapshot === old && (await readVocabularyRecords(repo)).revision === firstRevision)
  let observedDraft = false
  await session.run(() => {
    const current = session.current().vocabulary
    session.setVocabulary({ ...current, words: [{ ...current.words[0], meaning: 'Edited' }] })
    observedDraft = session.current().vocabulary.words[0].meaning === 'Edited' && session.getView().snapshot === old
    return true
  }, Boolean)
  check('Draft visible to command only', observedDraft)
  const edited = await readVocabularyRecords(repo)
  check('Edit durable before completion', edited.snapshot.vocabulary.words[0].meaning === 'Edited' && session.getView().snapshot.vocabulary.words[0].meaning === 'Edited')
  check('Word edit preserves all cards and history', eq(edited.snapshot.vocabulary.cards, vocabulary.cards))
  check('Edit preserves folders and study counters', eq(edited.snapshot.folders, folders) && eq(edited.snapshot.vocabulary.reviewDays, vocabulary.reviewDays))
  const newWord = { ...vocabulary.words[0], id: 'new-word', japanese: '地理', meaning: 'Geography' }
  const newCards = [createCard(newWord.id, 'english-recall'), createCard(newWord.id, 'japanese-recall')]
  await session.run(() => {
    const before = session.current()
    // Existing UI helpers do membership changes first, then vocabulary.
    session.setFolders({ ...before.folders, memberships: [...before.folders.memberships, { wordId: newWord.id, folderId: 'folder-z' }] })
    return session.setVocabulary({ ...before.vocabulary, words: [...before.vocabulary.words, newWord], cards: [...before.vocabulary.cards, ...newCards] })
  }, Boolean)
  const added = await readVocabularyRecords(repo)
  check('Atomic entry, two cards and membership addition', added.records.entries.length === 2 && added.records.cards.length === 4 && added.records.folderMemberships.length === 3)
  check('Original order maintained', added.snapshot.vocabulary.words.map(w => w.id).join() === 'word-z,new-word')
  const backup = await exportRepositoryVocabularyBackup(repo)
  const plan = await prepareVocabularyMigration(backup.backup)
  check('Active backup contains new entry and history', backup.revision === added.revision && plan.counts.entries === 2 && plan.counts.reviewHistory === 2)
  const stale = (await initializeVocabularyAuthority(repo, storage, false))!
  await session.run(() => {
    const before = session.current()
    session.setFolders({ ...before.folders, memberships: before.folders.memberships.filter(m => m.wordId !== 'word-z') })
    return session.setVocabulary({ ...before.vocabulary, words: before.vocabulary.words.filter(w => w.id !== 'word-z'), cards: before.vocabulary.cards.filter(c => c.wordId !== 'word-z') })
  }, Boolean)
  const removed = await readVocabularyRecords(repo)
  check('Deletion cascades history and memberships with entry/cards', removed.records.entries.length === 1 && removed.records.cards.length === 2 && removed.records.reviewHistory.length === 0 && removed.records.folderMemberships.length === 1)
  check('Unrelated folders and entry remain', eq(removed.snapshot.folders.folders, folders.folders) && removed.snapshot.vocabulary.words[0].id === 'new-word')
  check('Stale tab cannot overwrite committed changes', await rejects(() => stale.run(() => stale.setFolders({ ...stale.current().folders, memberships: [] }), Boolean), 'revision'))
  check('Stale tab view blocked until reload', !!stale.getView().error && await rejects(() => stale.run(() => true, Boolean), 'blocked'))
  check('Reload observes active data rather than stale legacy', eq((await initializeVocabularyAuthority(repo, storage, false))!.getView().snapshot, removed.snapshot))
  check('Legacy keys untouched after saves', eq(original, VOCABULARY_BACKUP_KEYS.map(key => storage.getItem(key))))
  const marker = values.get(VOCABULARY_AUTHORITY_KEY)!
  values.delete(VOCABULARY_AUTHORITY_KEY)
  check('Missing marker with initialized database fails closed', await rejects(() => initializeVocabularyAuthority(repo, storage, true), 'without an authority marker'))
  values.set(VOCABULARY_AUTHORITY_KEY, marker)
  const missing = await makeRepo()
  check('Missing active database fails closed', await rejects(() => initializeVocabularyAuthority(missing, storage, false), 'uninitialized'))
  values.set(VOCABULARY_BACKUP_KEYS[0], original[0]! + ' ')
  check('Older tab legacy modification blocks next save', await rejects(() => session.run(() => true, Boolean), 'legacy data changed'))
  check('Older tab legacy modification blocks startup', await rejects(() => initializeVocabularyAuthority(repo, storage, false), 'legacy data changed'))
  values.set(VOCABULARY_BACKUP_KEYS[0], original[0]!)
  // An interruption after pending marker, before database commit, is resumable.
  const interrupted = await setup()
  const failCommit: Repo = { ...interrupted.repo, async commit() { throw new Error('simulated crash') } }
  check('Initial failure leaves pending marker', await rejects(() => initializeVocabularyAuthority(failCommit, interrupted.storage, true), 'simulated crash') && readAuthority(interrupted.storage)?.state === 'pending')
  check('Legacy write fence also rejects pending authority', await rejects(() => assertLegacyVocabularyWritable(interrupted.storage), 'fenced'))
  check('Pending initialization resumes safely', !!await initializeVocabularyAuthority(interrupted.repo, interrupted.storage, false) && readAuthority(interrupted.storage)?.state === 'active')
  // Crash after database commit but before active marker.
  const crash = await setup()
  const failPublish = { ...crash.storage, setItem(key: string, value: string) { if (JSON.parse(value).state === 'active') throw new Error('simulated marker failure'); crash.storage.setItem(key, value) } }
  check('Interrupted publication leaves pending marker', await rejects(() => initializeVocabularyAuthority(crash.repo, failPublish, true), 'marker failure') && readAuthority(crash.storage)?.state === 'pending')
  const committedRevision = (await readVocabularyRecords(crash.repo)).revision
  check('Pending retry verifies committed migration without duplicate writes', !!await initializeVocabularyAuthority(crash.repo, crash.storage, false) && (await readVocabularyRecords(crash.repo)).revision === committedRevision)
  // Deferred real commit: do not report success or publish draft until receipt.
  const delayed = await setup()
  await initializeVocabularyAuthority(delayed.repo, delayed.storage, true)
  let resume!: () => void
  const wait = new Promise<void>(resolve => { resume = resolve })
  let request: RepositoryCommit<VocabularyRepositoryRecords> | undefined
  const delayedRepo: Repo = { ...delayed.repo, async commit(value) { request = value; await wait; return delayed.repo.commit(value) } }
  const delayedSession = (await initializeVocabularyAuthority(delayedRepo, delayed.storage, false))!
  const prior = delayedSession.getView().snapshot
  const pending = delayedSession.run(() => delayedSession.setVocabulary({ ...prior.vocabulary, words: prior.vocabulary.words.map(w => ({ ...w, meaning: 'New meaning' })) }), Boolean)
  check('No draft publication while save pending', delayedSession.getView().pending && delayedSession.getView().snapshot === prior)
  check('Single word edit sends exactly one mutation', request?.mutations.length === 1 && request.mutations[0].store === 'entries')
  check('Concurrent save rejected', await rejects(() => delayedSession.run(() => true, Boolean), 'already in progress'))
  resume()
  check('Successful receipt publishes state and clears pending', await pending && !delayedSession.getView().pending && delayedSession.getView().snapshot.vocabulary.words[0].meaning === 'New meaning')
  const failSession = (await initializeVocabularyAuthority({ ...delayed.repo, async commit() { throw new Error('quota') } }, delayed.storage, false))!
  const failBefore = failSession.getView().snapshot
  check('Repository rejection discards entire draft and blocks writes', await rejects(() => failSession.run(() => failSession.setFolders({ ...failBefore.folders, memberships: [] }), Boolean), 'quota') && failSession.getView().snapshot === failBefore && !!failSession.getView().error)
  check('Failed write left durable records untouched', eq((await readVocabularyRecords(delayed.repo)).snapshot, failBefore))
  const unknownSession = (await initializeVocabularyAuthority({ ...delayed.repo, async commit(value) { await delayed.repo.commit(value); throw new Error('unknown outcome') } }, delayed.storage, false))!
  const unknownBefore = unknownSession.getView().snapshot
  check('Unknown outcome never publishes optimistic state', await rejects(() => unknownSession.run(() => unknownSession.setFolders({ ...unknownBefore.folders, memberships: [] }), Boolean), 'unknown outcome') && unknownSession.getView().snapshot === unknownBefore)
  check('Reload resolves unknown outcome from durable records', (await initializeVocabularyAuthority(delayed.repo, delayed.storage, false))!.getView().snapshot.folders.memberships.length === 0)
  return { passed, failed: failures.length, failures }
}
