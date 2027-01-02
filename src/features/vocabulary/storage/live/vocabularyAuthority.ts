import { LOCAL_PROFILE, requireLocalProfile } from '../../../../shared/profile/domain/localProfile'
import type { ActiveProfile } from '../../../../shared/profile/domain/profileTypes'
import { SHARED_FOLDER_DATABASE_VERSION } from '../../../../shared/storage/repository/indexeddb/schema'
import { createSharedVocabularyRepository, readSharedFolderAuthority, validateActiveSharedFolders } from './sharedVocabularyRepository'
import { openIndexedDbRepository } from '../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { exportVocabularyLegacyBackup, prepareVocabularyMigration } from '../migration/vocabularyMigration'
import type { VocabularyRepositoryRecords } from '../migration/vocabularyMigration'
import { stagePlan } from '../migration/stageVocabularyMigration'
import { assertUninitializedVocabulary, readVocabularyRecords, VOCABULARY_SCOPE, VocabularyRepositorySession } from './vocabularyRepositorySession'
import { readScopedVocabulary } from './vocabularyScopedHydration'
import type { AsyncStudyRepository, MultiScopeStudyRepository } from '../../../../shared/storage/repository/contracts'

import { VOCABULARY_AUTHORITY_KEY } from './authorityKey'
export { VOCABULARY_AUTHORITY_KEY } from './authorityKey'
type MarkerBase = { version: 1; createdAt: number; digest: string }
export type VocabularyAuthorityMarker = MarkerBase & (
  { state: 'pending' | 'active' } | { state: 'restoring'; restoreDigest: string }
)
type Repo = AsyncStudyRepository<VocabularyRepositoryRecords>
export type MarkerStorage = Pick<Storage, 'getItem' | 'setItem'>

export function readAuthority(storage: Pick<Storage, 'getItem'>): VocabularyAuthorityMarker | null {
  const raw = storage.getItem(VOCABULARY_AUTHORITY_KEY)
  if (raw === null) return null
  const value = JSON.parse(raw) as VocabularyAuthorityMarker
  if (!value || value.version !== 1 || !['pending','active','restoring'].includes(value.state) || !Number.isSafeInteger(value.createdAt) || value.createdAt < 0 || typeof value.digest !== 'string' || !/^[0-9a-f]{64}$/.test(value.digest)) throw new Error('Invalid vocabulary authority marker.')
  if (value.state === 'restoring' && (typeof value.restoreDigest !== 'string' || !/^[0-9a-f]{64}$/.test(value.restoreDigest))) throw new Error('Invalid vocabulary restore marker.')
  return value
}

export async function verifyRetainedVocabulary(storage: Pick<Storage, 'getItem'>, marker: VocabularyAuthorityMarker) {
  const retained = await exportVocabularyLegacyBackup(storage, marker.createdAt)
  if (retained.sha256 !== marker.digest) throw new Error('Retained legacy data changed after activation. Recovery is required.')
  return retained
}

export async function initializeVocabularyAuthority(repo: Repo, storage: MarkerStorage, activate: boolean, hydration: 'scoped' | 'full' = 'scoped', sharedFolders = false, sharedRepository?: MultiScopeStudyRepository<VocabularyRepositoryRecords>) {
  let marker = readAuthority(storage)
  const initial = await repo.read(VOCABULARY_SCOPE, 'settings', { kind: 'keys', ids: ['study'] })
  if (!marker) {
    if (initial.revision !== null) throw new Error('Vocabulary database exists without an authority marker. Recovery is required; no overwrite attempted.')
    await assertUninitializedVocabulary(repo)
    if (!activate) return null
    const backup = await exportVocabularyLegacyBackup(storage)
    const plan = await prepareVocabularyMigration(backup)
    marker = { version: 1, state: 'pending', createdAt: backup.createdAt, digest: plan.sourceDigest }
    for (const value of backup.values) if (storage.getItem(value.key) !== value.raw) throw new Error('Legacy data changed before migration.')
    storage.setItem(VOCABULARY_AUTHORITY_KEY, JSON.stringify(marker))
  }
  if (marker.state === 'restoring') throw new Error('Backup restoration is pending. Open the recovery utility and resume with the same backup file.')
  if (marker.state === 'pending') {
    const backup = await exportVocabularyLegacyBackup(storage, marker.createdAt)
    if (backup.sha256 !== marker.digest) throw new Error('Legacy data changed during activation. Recovery is required.')
    const plan = await prepareVocabularyMigration(backup)
    // Same operation ID and identical content on crash retry.
    const report = await stagePlan(repo, plan, VOCABULARY_SCOPE)
    for (const value of backup.values) if (storage.getItem(value.key) !== value.raw) throw new Error('Legacy source changed during activation. Recovery is required.')
    const current = readAuthority(storage)
    if (current?.state !== 'pending' || current.digest !== marker.digest) throw new Error('Authority changed during migration.')
    const verification = await readVocabularyRecords(repo)
    if (verification.revision !== report.revision) throw new Error('Unexpected revision during activation.')
    marker = { ...marker, state: 'active' }
    storage.setItem(VOCABULARY_AUTHORITY_KEY, JSON.stringify(marker))
  }
  // Detect an older, unpatched tab writing after cutover. Never silently
  // merge its stale legacy changes or overwrite the new database.
  const retained = await verifyRetainedVocabulary(storage, marker)
  const loaded = await (hydration === 'scoped' ? readScopedVocabulary(repo) : readVocabularyRecords(repo))
  const expected = JSON.stringify(marker)
  const assertAuthority = () => {
    if (JSON.stringify(readAuthority(storage)) !== expected) throw new Error('Vocabulary authority changed. Reload required.')
    for (const value of retained.values) if (storage.getItem(value.key) !== value.raw) throw new Error('Retained legacy data changed. Close older tabs and recover before saving.')
  }
  assertAuthority()
  return new VocabularyRepositorySession(repo, loaded.revision, loaded.snapshot, loaded.records, assertAuthority, sharedFolders, hydration === 'scoped' ? readScopedVocabulary : readVocabularyRecords, sharedRepository)
}

/** Serialize initialization across updated tabs. Old code cannot participate:
 * close all old application tabs before activation. No writes to legacy keys. */
export async function openVocabularySession(activate: boolean, profile:ActiveProfile=LOCAL_PROFILE) {
  const {collectionId}=requireLocalProfile(profile)
  if (!navigator.locks) throw new Error('Vocabulary activation requires Web Locks in a secure browser context.')
  return navigator.locks.request('japanese-study-vocabulary-authority', async () => {
    const repo = await openIndexedDbRepository<VocabularyRepositoryRecords>()
    try {
      const shared = await readSharedFolderAuthority(repo,collectionId)
      if (shared && repo.databaseVersion !== SHARED_FOLDER_DATABASE_VERSION) throw new Error('Shared folder authority exists without the version fence.')
      if (!shared && repo.databaseVersion === SHARED_FOLDER_DATABASE_VERSION) throw new Error('Shared folder activation is pending. Open the shared folder migration utility to complete activation with a fresh backup.')
      if (shared) {
        if (readAuthority(localStorage)?.state !== 'active') throw new Error('Shared folder authority requires active Vocabulary storage.')
        await validateActiveSharedFolders(repo, shared,collectionId)
      }
      const session = await initializeVocabularyAuthority(shared ? createSharedVocabularyRepository(repo,false,collectionId) : repo, localStorage, activate, 'scoped', !!shared, shared ? repo : undefined)
      if (!session) repo.close()
      return session
    } catch (error) { repo.close(); throw error }
  })
}

/** Non-destructive preflight for the older single-module deletion dialog.
 * The transactional guard remains authoritative if another module races. */
export async function assertVocabularyOnlyFolderDeletion(profile:ActiveProfile=LOCAL_PROFILE) {
  const {collectionId}=requireLocalProfile(profile)
  const repo=await openIndexedDbRepository({existingOnly:true})
  try {
    for(const feature of ['grammar','kanji']) {
      const state=await repo.read({collectionId,feature},'settings',{kind:'keys',ids:[]})
      if(state.revision!==null)throw new Error('Use the Grammar Library to delete shared folders and review the impact on all modules.')
    }
  } finally {repo.close()}
}
