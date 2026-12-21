import { assertLegacySnapshotCurrent, verifyLegacyBackup } from '../../../../../shared/storage/migration/legacyBackup'
import { canonicalJson } from '../../../../../shared/storage/repository/indexeddb/requestDigest'
import { createMemoryRepository } from '../../../../../shared/storage/repository/tests/memoryRepository'
import { decodeVocabulary } from '../../vocabStorage'
import { migrateFolderData } from '../../../folders/storage/folderStorage'
import { exportVocabularyLegacyBackup, prepareVocabularyMigration, reconstructLegacyVocabulary, VOCABULARY_BACKUP_KEYS } from '../vocabularyMigration'
import type { VocabularyRepositoryRecords } from '../vocabularyMigration'
import { stageVocabularyMigration } from '../stageVocabularyMigration'
import { fixtureBackup, migrationFixture } from './migrationFixture'
import type { AsyncStudyRepository, RepositoryReadQuery, RepositoryReadResult, RepositoryRevision, RepositoryScope, RepositoryStore } from '../../../../../shared/storage/repository/contracts'

export async function runVocabularyMigrationTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) { if (condition) passed++; else { failed++; console.error(label) } }
  async function rejects(action: () => unknown, message?: string) {
    try { await action(); return false } catch (error) { return !message || String(error).includes(message) }
  }
  const equal = (a: unknown,b: unknown) => canonicalJson(a) === canonicalJson(b)
  const { vocabulary, folders } = migrationFixture()
  const { backup, values, storage } = await fixtureBackup(vocabulary, folders)
  const before = [...values]
  check('Backup contains original exact raw strings', backup.values.every(v => v.raw === values.get(v.key)))
  check('Backup has versioned manifest and SHA-256 checksum', backup.version === 1 && /^[a-f0-9]{64}$/.test(backup.sha256))
  check('File serialization round trip verifies', equal(await verifyLegacyBackup(JSON.parse(JSON.stringify(backup)), 'vocabulary', VOCABULARY_BACKUP_KEYS), backup))
  check('Tampered source rejected', await rejects(() => prepareVocabularyMigration({ ...backup, values: [{ ...backup.values[0], raw: '{}' }, backup.values[1]] }), 'checksum'))
  check('Altered timestamp rejected', await rejects(() => prepareVocabularyMigration({ ...backup, createdAt: backup.createdAt + 1 }), 'checksum'))
  check('Wrong feature rejected', await rejects(() => prepareVocabularyMigration({ ...backup, feature: 'grammar' }), 'envelope'))
  check('Wrong manifest version rejected', await rejects(() => prepareVocabularyMigration({ ...backup, version: 2 }), 'envelope'))
  check('Wrong key order rejected', await rejects(() => prepareVocabularyMigration({ ...backup, values: [...backup.values].reverse() }), 'envelope'))
  check('Unexpected key rejected', await rejects(() => prepareVocabularyMigration({ ...backup, values: [...backup.values, { key: 'other', raw: null }] }), 'envelope'))
  const empty = await fixtureBackup(null,null)
  check('Missing keys retained as null and not empty strings', empty.backup.values.every(v => v.raw === null))
  const emptyPlan = await prepareVocabularyMigration(empty.backup)
  check('Empty source has empty domain stores and one settings record', emptyPlan.counts.entries === 0 && emptyPlan.counts.cards === 0 && emptyPlan.counts.settings === 1)
  check('Missing daily usage is not materialized', !('reviewDays' in reconstructLegacyVocabulary(emptyPlan.records).vocabulary))
  const rawBad = await exportVocabularyLegacyBackup({ getItem: key => key === VOCABULARY_BACKUP_KEYS[0] ? '{bad' : null })
  check('Malformed raw JSON can still be backed up exactly', rawBad.values[0].raw === '{bad')
  check('Malformed JSON cannot be migrated', await rejects(() => prepareVocabularyMigration(rawBad)))
  const rawEmpty = await exportVocabularyLegacyBackup({ getItem: () => '' })
  check('Empty strings preserved in backup but rejected by migration', rawEmpty.values.every(v => v.raw === '') && await rejects(() => prepareVocabularyMigration(rawEmpty)))
  let reads = 0
  check('Source change during double read aborts capture', await rejects(() => exportVocabularyLegacyBackup({ getItem: () => ++reads <= 2 ? 'old' : 'new' }), 'changed'))
  const racing = exportVocabularyLegacyBackup(storage)
  values.set(VOCABULARY_BACKUP_KEYS[0], 'changed')
  check('Source change during async checksum aborts capture', await rejects(() => racing, 'changed'))
  check('Stale backup comparison fails', await rejects(() => assertLegacySnapshotCurrent(storage, backup.values), 'changed'))
  values.set(VOCABULARY_BACKUP_KEYS[0], before[0][1])
  assertLegacySnapshotCurrent(storage, backup.values)
  const plan = await prepareVocabularyMigration(backup)
  check('Modern source needs no normalization', plan.normalizations.length === 0)
  check('Expected counts preserved', equal(plan.counts, { entries: 1, cards: 2, reviewHistory: 2, folders: 2, folderMemberships: 2, dailyUsage: 2, settings: 1 }))
  check('Cards retain identities, positions and exact due timestamp without embedded history', plan.records.cards[0].id === 'card-z' && plan.records.cards[0].position === 0 && plan.records.cards[1].position === 1 && plan.records.cards[0].dueAt === vocabulary.cards[0].dueAt && !('history' in plan.records.cards[0]))
  check('Legacy scheduler absence remains absent', !('scheduling' in plan.records.cards[1]))
  check('Flags and suspension and reset timestamp preserved', plan.records.cards[0].flagged === true && plan.records.cards[0].suspended === true && plan.records.cards[0].lastResetAt === vocabulary.cards[0].lastResetAt)
  check('Review array order kept despite timestamp ties and reverse ID order', plan.records.reviewHistory.map(r => r.id + ':' + r.sequence).join() === 'review-z:0,review-a:1')
  check('Legacy event optional stage and scheduler remain absent, extra mode retained', !('stageBefore' in plan.records.reviewHistory[1]) && !('schedulerId' in plan.records.reviewHistory[1]) && plan.records.reviewHistory[1].mode === 'extra')
  check('Folder parents, original order, and memberships kept', plan.records.folders[0].id === 'folder-z' && plan.records.folders[1].parentId === 'folder-z' && plan.records.folderMemberships.length === 2)
  check('Lossless reconstruction of normalized modern data', equal(reconstructLegacyVocabulary(plan.records), { vocabulary, folders }))
  const explicitEmpty = await fixtureBackup({ ...vocabulary, reviewDays: {} }, folders)
  const explicitPlan = await prepareVocabularyMigration(explicitEmpty.backup)
  check('Explicit empty reviewDays retained', equal(reconstructLegacyVocabulary(explicitPlan.records).vocabulary.reviewDays, {}))
  const oldV = { ...vocabulary, version: 1, words: [{ ...vocabulary.words[0], japanese: '地理', furigana: 'ちり', partOfSpeech: 'noun', unit: 'obsolete' }] }
  const oldF = { ...folders, version: 2, folders: [{ ...folders.folders[0], parentId: 'main' }, folders.folders[1]] }
  const old = await fixtureBackup(oldV, oldF)
  const legacy = await prepareVocabularyMigration(old.backup)
  check('Expected legacy furigana, POS and root normalizations reported', legacy.normalizations.some(s => s.includes('furigana')) && legacy.normalizations.some(s => s.includes('partOfSpeech')) && legacy.normalizations.some(s => s.includes('legacy root')) && legacy.normalizations.some(s => s.includes('unit/chapter')))
  check('Version 1/2 legacy projection matches established decoders', equal(reconstructLegacyVocabulary(legacy.records), { vocabulary: decodeVocabulary(old.backup.values[0].raw!), folders: migrateFolderData(oldF) }))
  check('Original legacy data remains exact in backup', JSON.parse(old.backup.values[0].raw!).words[0].furigana === 'ちり' && JSON.parse(old.backup.values[1].raw!).folders[0].parentId === 'main')
  const invalid = async (v: unknown, f: unknown, message?: string) => rejects(async () => prepareVocabularyMigration((await fixtureBackup(v,f)).backup), message)
  check('Unsupported source version rejected', await invalid({ ...vocabulary, version: 99 }, folders, 'version'))
  check('Unknown top-level field rejected', await invalid({ ...vocabulary, unexpected: true }, folders, 'unknown field'))
  check('Unknown word property rejected rather than discarded', await invalid({ ...vocabulary, words: [{ ...vocabulary.words[0], future: 1 }] }, folders, 'unknown field'))
  check('Duplicate entries rejected', await invalid({ ...vocabulary, words: [...vocabulary.words, ...vocabulary.words] }, folders, 'Unique vocabulary IDs'))
  check('Missing card rejected', await invalid({ ...vocabulary, cards: [vocabulary.cards[0]] }, folders, 'missing flashcards'))
  check('Invalid scheduling timestamp rejected', await invalid({ ...vocabulary, cards: [{ ...vocabulary.cards[0], dueAt: -1 }, vocabulary.cards[1]] }, folders, 'scheduling'))
  check('Duplicate review ID across cards rejected', await invalid({ ...vocabulary, cards: [vocabulary.cards[0], { ...vocabulary.cards[1], history: [vocabulary.cards[0].history[0]] }] }, folders, 'Duplicate review ID'))
  check('Response time field rejected', await invalid({ ...vocabulary, cards: [{ ...vocabulary.cards[0], history: [{ ...vocabulary.cards[0].history[0], responseTime: 3 }] }, vocabulary.cards[1]] }, folders, 'unknown field'))
  check('Invalid daily limits rejected', await invalid({ ...vocabulary, dailyLimits: { newCards: -1, reviewCards: null } }, folders))
  check('Invalid daily usage rejected', await invalid({ ...vocabulary, reviewDays: { '2026-12-21': { newCards: -1, reviewCards: 0 } } }, folders, 'Invalid daily usage'))
  check('Duplicate membership blocked, not discarded', await invalid(vocabulary, { ...folders, memberships: [...folders.memberships, folders.memberships[0]] }, 'discard memberships'))
  check('Orphaned folder membership blocked', await invalid(vocabulary, { ...folders, memberships: [{ wordId: 'word-z', folderId: 'missing' }] }, 'discard memberships'))
  check('Orphaned entry membership blocked', await invalid(vocabulary, { ...folders, memberships: [{ wordId: 'missing', folderId: 'folder-z' }] }, 'orphaned memberships'))
  check('Folder cycle blocked, not silently repaired', await invalid(vocabulary, { ...folders, folders: [{ ...folders.folders[0], parentId: 'folder-a' }, folders.folders[1]] }, 'repair an orphan or cycle'))
  check('Invalid academic assignment rejected instead of silently reset', await invalid({ ...vocabulary, words: [{ ...vocabulary.words[0], lesson: 'invalid' }] }, folders, 'academic assignment'))

  const repo = createMemoryRepository<VocabularyRepositoryRecords>()
  const staged = await stageVocabularyMigration(repo, backup)
  check('Complete migration record readback verified', equal(staged.counts, plan.counts) && !staged.replayed)
  const replay = await stageVocabularyMigration(repo, backup)
  check('Identical backup retry is idempotent', replay.replayed && replay.revision === staged.revision)
  const scope = { collectionId: 'migration-rehearsal:' + backup.sha256, feature: 'vocabulary' }
  check('Other collection untouched', (await repo.read({ ...scope, collectionId: 'local' }, 'entries', { kind: 'keys', ids: ['word-z'] })).revision === null)
  check('Source bytes never changed', equal([...values], before))
  const other = createMemoryRepository<VocabularyRepositoryRecords>()
  await other.commit({ scope, expectedRevision: null, operationId: 'foreign', mutations: [{ store: 'settings', kind: 'insert', record: { id: 'study', reviewDaysPresent: false } }] })
  check('Refuses initialized unrelated scope', await rejects(() => stageVocabularyMigration(other, backup), 'revision changed'))
  const failedRepo = createMemoryRepository<VocabularyRepositoryRecords>()
  const failure: AsyncStudyRepository<VocabularyRepositoryRecords> = { ...failedRepo, async commit() { throw new Error('simulated interruption') } }
  check('Interrupted commit cannot report success', await rejects(() => stageVocabularyMigration(failure, backup), 'interruption'))
  check('Fresh retry after failed commit works', !(await stageVocabularyMigration(failedRepo, backup)).replayed)
  const badRead = createMemoryRepository<VocabularyRepositoryRecords>()
  const mismatched: AsyncStudyRepository<VocabularyRepositoryRecords> = {
    ...badRead,
    async read<K extends RepositoryStore>(scope: RepositoryScope, store: K, query: RepositoryReadQuery<K>, revision?: RepositoryRevision): Promise<RepositoryReadResult<VocabularyRepositoryRecords[K]>> {
      const result = await badRead.read(scope, store, query, revision)
      if (store === 'entries' && revision && result.records.length) return { ...result, records: result.records.map(r => ({ ...r, meaning: 'corrupt' })) }
      return result
    }
  }
  check('Same count but changed record body fails verification', await rejects(() => stageVocabularyMigration(mismatched, backup), 'readback mismatch'))
  const many = { ...vocabulary, cards: [{ ...vocabulary.cards[0], history: Array.from({ length: 501 }, (_, i) => ({ ...vocabulary.cards[0].history[0], id: 'event-' + i })) }, vocabulary.cards[1]] }
  const large = await fixtureBackup(many, folders)
  check('Readback traverses more than one bounded page', (await stageVocabularyMigration(createMemoryRepository<VocabularyRepositoryRecords>(), large.backup)).counts.reviewHistory === 501)
  check('Empty source can stage and verify settings without inventing cards', (await stageVocabularyMigration(createMemoryRepository<VocabularyRepositoryRecords>(), empty.backup)).counts.cards === 0)
  return { passed, failed }
}
