import { createSharedVocabularyRepository, readSharedFolderAuthority, validateActiveSharedFolders } from './sharedVocabularyRepository'
import { SHARED_FOLDER_DATABASE_VERSION } from '../../../../shared/storage/repository/indexeddb/schema'
import { openIndexedDbRepository } from '../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { exportVocabularyLegacyBackup, VOCABULARY_BACKUP_KEYS } from '../migration/vocabularyMigration'
import type { VocabularyRepositoryRecords } from '../migration/vocabularyMigration'
import { readAuthority, verifyRetainedVocabulary } from './vocabularyAuthority'
import { assertUninitializedVocabulary, readVocabularyRecords, VOCABULARY_SCOPE } from './vocabularyRepositorySession'
import type { VocabularySnapshot } from './vocabularyRepositorySession'
import type { AsyncStudyRepository } from '../../../../shared/storage/repository/contracts'

export function exportVocabularySnapshotBackup(snapshot: VocabularySnapshot, createdAt = Date.now()) {
  if (snapshot.vocabulary.historySummaryTimeZone !== undefined || snapshot.vocabulary.cards.some(card => card.historySummary)) throw new Error('Complete history is required for a portable backup.')
  const values = new Map<string, string>([
    [VOCABULARY_BACKUP_KEYS[0], JSON.stringify(snapshot.vocabulary)],
    [VOCABULARY_BACKUP_KEYS[1], JSON.stringify(snapshot.folders)]
  ])
  return exportVocabularyLegacyBackup({ getItem: key => values.get(key) ?? null }, createdAt)
}

export async function exportRepositoryVocabularyBackup(repo: AsyncStudyRepository<VocabularyRepositoryRecords>) {
  const { snapshot, revision } = await readVocabularyRecords(repo)
  return { backup: await exportVocabularySnapshotBackup(snapshot), revision }
}

/** Never label frozen legacy bytes as current when an initialized database
 * exists but its authority marker is missing. Recovery export is explicit. */
export async function exportCurrentVocabularyBackup() {
  const marker = readAuthority(localStorage)
  const repo = await openIndexedDbRepository<VocabularyRepositoryRecords>()
  try {
    if (!marker) {
      const state = await repo.read(VOCABULARY_SCOPE, 'settings', { kind: 'keys', ids: ['study'] })
      if (state.revision !== null) throw new Error('Database exists without authority marker. Use the recovery utility to export the readable database.')
      await assertUninitializedVocabulary(repo)
      const backup = await exportVocabularyLegacyBackup(localStorage)
      if (readAuthority(localStorage)) throw new Error('Authority changed during export. Retry after reload.')
      return { backup, backend: 'localStorage' as const }
    }
    if (marker.state !== 'active') throw new Error('Activation or restore is pending. Current export is blocked.')
    await verifyRetainedVocabulary(localStorage, marker)
    const shared = await readSharedFolderAuthority(repo)
    if (shared && repo.databaseVersion !== SHARED_FOLDER_DATABASE_VERSION) throw new Error('Shared folder authority without version fence.')
    if (shared) await validateActiveSharedFolders(repo,shared)
    const result = await exportRepositoryVocabularyBackup(shared ? createSharedVocabularyRepository(repo) : repo)
    if (JSON.stringify(readAuthority(localStorage)) !== JSON.stringify(marker)) throw new Error('Authority changed during export. Retry after reload.')
    await verifyRetainedVocabulary(localStorage, marker)
    return { ...result, backend: 'indexeddb' as const }
  } finally { repo.close() }
}

/** Explicit emergency export: does not infer or change authority. A readable
 * verified database can be copied to a different clean origin for recovery. */
export async function exportReadableVocabularyDatabase() {
  const repo = await openIndexedDbRepository<VocabularyRepositoryRecords>()
  try {
    const shared = await readSharedFolderAuthority(repo)
    if (shared) await validateActiveSharedFolders(repo,shared)
    return await exportRepositoryVocabularyBackup(shared ? createSharedVocabularyRepository(repo) : repo)
  }
  finally { repo.close() }
}
