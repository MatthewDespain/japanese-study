import { validateSharedFolderTree } from '../../../../shared/folders/repository/sharedFolderDomain'
import { createSharedVocabularyRepository, readSharedFolderAuthority, validateActiveSharedFolders } from './sharedVocabularyRepository'
import { SHARED_FOLDER_DATABASE_VERSION } from '../../../../shared/storage/repository/indexeddb/schema'
import type { AsyncStudyRepository, RepositoryRevision } from '../../../../shared/storage/repository/contracts'
import { assertLegacySnapshotCurrent, verifyLegacyBackup } from '../../../../shared/storage/migration/legacyBackup'
import type { LegacyBackup } from '../../../../shared/storage/migration/legacyBackup'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import { openIndexedDbRepository } from '../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { VOCABULARY_BACKUP_KEYS, exportVocabularyLegacyBackup, prepareVocabularyMigration } from '../migration/vocabularyMigration'
import type { VocabularyMigrationPlan, VocabularyRepositoryRecords } from '../migration/vocabularyMigration'
import { alignVocabularyPositions, normalizeVocabularyPositions } from '../migration/vocabularyRecordOrder'
import { stagePlan, verifyVocabularyPlan } from '../migration/stageVocabularyMigration'
import { assertUninitializedVocabulary, diffVocabularyRecords, readVocabularyRecords, VOCABULARY_SCOPE } from './vocabularyRepositorySession'
import { exportVocabularySnapshotBackup } from './currentVocabularyBackup'
import { readAuthority, verifyRetainedVocabulary, VOCABULARY_AUTHORITY_KEY } from './vocabularyAuthority'
import type { MarkerStorage, VocabularyAuthorityMarker } from './vocabularyAuthority'

type Repo = AsyncStudyRepository<VocabularyRepositoryRecords>
type Mode = 'replace' | 'recover-missing' | 'fresh' | 'resume'
export const RESTORE_CONFIRMATION = 'RESTORE VOCABULARY'

export interface RestorePreview {
  readonly mode: Mode
  readonly sourceDigest: string
  readonly expectedRevision: RepositoryRevision
  readonly sourceCounts: VocabularyMigrationPlan['counts']
  readonly currentCounts: VocabularyMigrationPlan['counts'] | null
  readonly changes: number
  readonly normalizations: readonly string[]
  readonly safetyBackup: LegacyBackup | null
  /** Internal binding to the exact reviewed authority and retained source. */
  readonly marker: VocabularyAuthorityMarker | null
  readonly retained: LegacyBackup
}

function assertContext(storage: MarkerStorage, preview: Pick<RestorePreview, 'marker' | 'retained'>) {
  if (canonicalJson(readAuthority(storage)) !== canonicalJson(preview.marker)) throw new Error('Storage authority changed; prepare restore again.')
  assertLegacySnapshotCurrent(storage, preview.retained.values)
}

/** Read-only planning. A healthy initialized database must be fully readable
 * and exportable; missing/invalid authority or corruption is not permission
 * to overwrite. Empty new origins and an active-but-missing database recover
 * without destructive operations. */
export async function prepareVocabularyRestore(repo: Repo, storage: MarkerStorage, source: unknown): Promise<RestorePreview> {
  const plan = await prepareVocabularyMigration(source)
  const marker = readAuthority(storage)
  if (marker?.state === 'pending') throw new Error('Legacy activation is pending. Finish activation before restoring a backup.')
  const retained = marker ? await verifyRetainedVocabulary(storage, marker) : await exportVocabularyLegacyBackup(storage)
  const first = await repo.read(VOCABULARY_SCOPE, 'settings', { kind: 'keys', ids: ['study'] })
  const base = { sourceDigest: plan.sourceDigest, sourceCounts: plan.counts, normalizations: plan.normalizations, marker, retained, expectedRevision: first.revision }
  if (marker?.state === 'restoring') {
    if (marker.restoreDigest !== plan.sourceDigest) throw new Error('Resume requires the exact original restore backup.')
    if (first.revision === null) await assertUninitializedVocabulary(repo)
    assertContext(storage, base)
    return { ...base, mode: 'resume', currentCounts: null, changes: first.revision === null ? Object.values(plan.counts).reduce((a,b) => a+b,0) : 0, safetyBackup: null }
  }
  if (first.revision === null) {
    await assertUninitializedVocabulary(repo)
    if (!marker && retained.values.some(value => value.raw !== null)) throw new Error('Legacy data exists. Activate and back it up before restoring another backup.')
    assertContext(storage, base)
    return { ...base, mode: marker ? 'recover-missing' : 'fresh', currentCounts: null, changes: Object.values(plan.counts).reduce((a,b) => a+b,0), safetyBackup: null }
  }
  if (!marker) throw new Error('Database exists without an authority marker. Export the readable database and recover on a clean origin; no overwrite allowed.')
  const current = await readVocabularyRecords(repo)
  if (current.revision !== first.revision) throw new Error('Database changed during restore preview.')
  const safetyBackup = await exportVocabularySnapshotBackup(current.snapshot)
  const verified = await prepareVocabularyMigration(safetyBackup)
  // Ensure the portable safety file really captures every committed record.
  if (diffVocabularyRecords(normalizeVocabularyPositions(current.records), verified.records).length) throw new Error('Safety backup does not match current records.')
  assertContext(storage, base)
  return { ...base, mode: 'replace', currentCounts: verified.counts, changes: diffVocabularyRecords(current.records, alignVocabularyPositions(current.records, plan.records)).length, safetyBackup }
}

export interface RestoreReport {
  readonly mode: Mode
  readonly revision: string
  readonly counts: VocabularyMigrationPlan['counts']
  readonly sourceDigest: string
  readonly mutations: number
}

/** Recompute and revalidate everything before the single compare-and-commit.
 * A reselected safety file must cryptographically match the preview and the
 * current records; no unconfirmed UI click alone authorizes destruction. */
export async function restoreVocabularyBackup(repo: Repo, storage: MarkerStorage, source: unknown, reviewed: RestorePreview, savedSafety: unknown, confirmation: string): Promise<RestoreReport> {
  if (confirmation !== RESTORE_CONFIRMATION) throw new Error('Explicit restore confirmation required.')
  const plan = await prepareVocabularyMigration(source)
  if (plan.sourceDigest !== reviewed.sourceDigest) throw new Error('Restore source changed; prepare restore again.')
  assertContext(storage, reviewed)
  // Re-create current decision to avoid trusting arbitrary UI preview fields.
  const fresh = await prepareVocabularyRestore(repo, storage, source)
  if (fresh.mode !== reviewed.mode || fresh.expectedRevision !== reviewed.expectedRevision || canonicalJson(fresh.marker) !== canonicalJson(reviewed.marker)) throw new Error('Database or recovery mode changed; prepare restore again.')
  if (fresh.mode === 'replace') {
    if (!reviewed.safetyBackup || !savedSafety) throw new Error('Download and reselect the pre-restore safety backup.')
    const verified = await verifyLegacyBackup(savedSafety, 'vocabulary', VOCABULARY_BACKUP_KEYS)
    if (verified.sha256 !== reviewed.safetyBackup.sha256) throw new Error('Safety backup does not match the reviewed current database.')
    const safetyPlan = await prepareVocabularyMigration(verified)
    const current = await readVocabularyRecords(repo)
    if (current.revision !== reviewed.expectedRevision) throw new Error('Database changed after safety backup. Prepare restore again.')
    if (diffVocabularyRecords(normalizeVocabularyPositions(current.records), safetyPlan.records).length) throw new Error('Safety backup does not match current records.')
    const target = {...plan,records:alignVocabularyPositions(current.records, plan.records)}
    const mutations = diffVocabularyRecords(current.records, target.records)
    assertContext(storage, reviewed)
    const revision = mutations.length ? (await repo.commit({ scope: VOCABULARY_SCOPE, expectedRevision: current.revision, operationId: crypto.randomUUID(), mutations })).revision : current.revision
    // A failure here never triggers a blind rollback or repeats a new write.
    await verifyVocabularyPlan(repo, target, VOCABULARY_SCOPE, revision)
    assertContext(storage, reviewed)
    return { mode: fresh.mode, revision, counts: plan.counts, sourceDigest: plan.sourceDigest, mutations: mutations.length }
  }
  // No live records are being replaced. An explicit journal on a fresh origin
  // prevents startup from treating a partly completed restore as legacy data.
  let marker = fresh.marker
  if (fresh.mode === 'fresh') {
    marker = { version: 1, state: 'restoring', createdAt: fresh.retained.createdAt, digest: fresh.retained.sha256, restoreDigest: plan.sourceDigest }
    assertContext(storage, fresh)
    storage.setItem(VOCABULARY_AUTHORITY_KEY, JSON.stringify(marker))
  }
  if (!marker) throw new Error('Missing recovery marker.')
  const context = { marker, retained: fresh.retained }
  assertContext(storage, context)
  const result = await stagePlan(repo, plan, VOCABULARY_SCOPE)
  assertContext(storage, context)
  if (marker.state === 'restoring') {
    // stagePlan verifies all records at the transaction receipt revision,
    // including deterministic replay after interruption before publication.
    storage.setItem(VOCABULARY_AUTHORITY_KEY, JSON.stringify({ version: 1, state: 'active', createdAt: marker.createdAt, digest: marker.digest }))
  }
  return { mode: fresh.mode, revision: result.revision, counts: result.counts, sourceDigest: plan.sourceDigest, mutations: result.replayed ? 0 : Object.values(plan.counts).reduce((a,b) => a+b,0) }
}

async function withRecoveryRepository<T>(source:unknown, work: (repo: Repo) => Promise<T>) {
  if (!navigator.locks) throw new Error('Recovery requires Web Locks on a secure browser origin.')
  return navigator.locks.request('japanese-study-vocabulary-authority', async () => {
    const repo = await openIndexedDbRepository<VocabularyRepositoryRecords>()
    try {
      const shared=await readSharedFolderAuthority(repo)
      if (shared) {
        if (repo.databaseVersion!==SHARED_FOLDER_DATABASE_VERSION || readAuthority(localStorage)?.state!=='active') throw new Error('Shared folder authority is inconsistent. Use read-only export and recover on a clean origin.')
        // Preserve existing F.7 recovery while Vocabulary is the only module.
        // Once Grammar or Kanji exists, never overwrite shared folder content
        // using a Vocabulary-only portable backup.
        for(const feature of ['grammar','kanji']) {
          const state=await repo.read({collectionId:VOCABULARY_SCOPE.collectionId,feature},'settings',{kind:'keys',ids:[]})
          if(state.revision!==null) throw new Error('Other study modules are initialized. Vocabulary-only restore cannot replace shared folders. Recover on a clean origin.')
        }
        validateSharedFolderTree((await prepareVocabularyMigration(source)).records.folders)
        await validateActiveSharedFolders(repo,shared)
        return await work(createSharedVocabularyRepository(repo,true))
      }
      if(repo.databaseVersion===SHARED_FOLDER_DATABASE_VERSION) throw new Error('Shared folder activation pending. Resume activation or export readable Vocabulary data; no restore performed.')
      return await work(repo)
    }
    finally { repo.close() }
  })
}
export const previewLiveVocabularyRestore = (source: unknown) => withRecoveryRepository(source, repo => prepareVocabularyRestore(repo, localStorage, source))
export const executeLiveVocabularyRestore = (source: unknown, preview: RestorePreview, savedSafety: unknown, confirmation: string) =>
  withRecoveryRepository(source, repo => restoreVocabularyBackup(repo, localStorage, source, preview, savedSafety, confirmation))
