import { REPOSITORY_STORES } from '../../../../shared/storage/repository/contracts'
import type { AsyncStudyRepository, RepositoryCommit, RepositoryMutation, RepositoryScope, RepositoryStore } from '../../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import { openIndexedDbRepository } from '../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { prepareVocabularyMigration } from './vocabularyMigration'
import type { VocabularyMigrationPlan, VocabularyRepositoryRecords } from './vocabularyMigration'

type Repo = AsyncStudyRepository<VocabularyRepositoryRecords>
export interface MigrationVerification {
  readonly sourceDigest: string
  readonly counts: VocabularyMigrationPlan['counts']
  readonly normalizations: readonly string[]
  readonly revision: string
  readonly replayed: boolean
}
const PAGE_SIZE = 500
const TEMP_PREFIX = 'japanese-study-f7c5c-rehearsal-'

/** Verify complete readback, not just counts. All reads pinned to the commit's
 * revision; any intervening change invalidates the verification. */
async function verifyStore<K extends RepositoryStore>(repo: Repo, scope: RepositoryScope, store: K, plan: VocabularyMigrationPlan, revision: string): Promise<void> {
  const expected = new Map(plan.records[store].map(record => [record.id, record]))
  let cursor: string | undefined
  const seenCursors = new Set<string>()
  do {
    const page = await repo.read(scope, store, { kind: 'page', filter: { kind: 'all' }, limit: PAGE_SIZE, ...(cursor === undefined ? {} : { cursor }) }, revision)
    if (page.revision !== revision || page.records.length > PAGE_SIZE) throw new Error('Invalid readback revision or page: ' + store)
    for (const record of page.records) {
      const original = expected.get(record.id)
      if (!original || canonicalJson(record) !== canonicalJson(original)) throw new Error('Migration readback mismatch: ' + store + ' / ' + record.id)
      expected.delete(record.id)
    }
    cursor = page.nextCursor ?? undefined
    if (cursor !== undefined) {
      if (!page.records.length || seenCursors.has(cursor)) throw new Error('Readback cursor did not advance')
      seenCursors.add(cursor)
    }
  } while (cursor !== undefined)
  if (expected.size) throw new Error('Migration readback missing ' + expected.size + ' records in ' + store)
}

export async function verifyVocabularyPlan(repo: Repo, plan: VocabularyMigrationPlan, scope: RepositoryScope, revision: string) {
  for (const store of REPOSITORY_STORES) await verifyStore(repo, scope, store, plan, revision)
}

export async function stagePlan(repo: Repo, plan: VocabularyMigrationPlan, scope: RepositoryScope = { collectionId: 'migration-rehearsal:' + plan.sourceDigest, feature: 'vocabulary' }): Promise<MigrationVerification> {
  const first = await repo.read(scope, 'entries', { kind: 'page', filter: { kind: 'all' }, limit: 1 })
  if (first.revision === null) {
    for (const store of REPOSITORY_STORES) {
      const page = await repo.read(scope, store, { kind: 'page', filter: { kind: 'all' }, limit: 1 }, null)
      if (page.records.length || page.nextCursor !== null) throw new Error('Uninitialized migration scope contains records.')
    }
  }
  const r = plan.records
  const mutations: RepositoryMutation<VocabularyRepositoryRecords>[] = [
    ...r.entries.map(record => ({ store: 'entries' as const, kind: 'insert' as const, record })),
    ...r.cards.map(record => ({ store: 'cards' as const, kind: 'insert' as const, record })),
    ...r.reviewHistory.map(record => ({ store: 'reviewHistory' as const, kind: 'insert' as const, record })),
    ...r.folders.map(record => ({ store: 'folders' as const, kind: 'insert' as const, record })),
    ...r.folderMemberships.map(record => ({ store: 'folderMemberships' as const, kind: 'insert' as const, record })),
    ...r.dailyUsage.map(record => ({ store: 'dailyUsage' as const, kind: 'insert' as const, record })),
    ...r.settings.map(record => ({ store: 'settings' as const, kind: 'insert' as const, record }))
  ]
  const request: RepositoryCommit<VocabularyRepositoryRecords> = {
    scope, expectedRevision: null, operationId: 'legacy-migration:' + plan.sourceDigest, mutations
  }
  // On retry the adapter checks the existing operation receipt first; a foreign
  // initialized scope cannot be overwritten. All legacy payload fits one atomic
  // commit by design; this is not a large hosted-database import API.
  const receipt = await repo.commit(request)
  await verifyVocabularyPlan(repo, plan, scope, receipt.revision)
  return { sourceDigest: plan.sourceDigest, counts: plan.counts, normalizations: plan.normalizations, revision: receipt.revision, replayed: receipt.replayed }
}

/** Internal/test seam; callers must supply an isolated repository. */
export async function stageVocabularyMigration(repo: Repo, backup: unknown): Promise<MigrationVerification> {
  return stagePlan(repo, await prepareVocabularyMigration(backup))
}

function deleteRehearsal(name: string): Promise<void> {
  if (!name.startsWith(TEMP_PREFIX)) return Promise.reject(new Error('Not a rehearsal database'))
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error ?? new Error('Rehearsal cleanup failed'))
    request.onblocked = () => reject(new Error('Rehearsal cleanup blocked: ' + name))
  })
}

export async function rehearseVocabularyMigration(backup: unknown): Promise<MigrationVerification> {
  const plan = await prepareVocabularyMigration(backup)
  if (!globalThis.indexedDB || !globalThis.crypto?.randomUUID || !globalThis.crypto?.subtle) throw new Error('IndexedDB rehearsal requires a secure supported browser.')
  const name = TEMP_PREFIX + crypto.randomUUID()
  let report: MigrationVerification | undefined
  let originalError: unknown
  try {
    const repo = await openIndexedDbRepository<VocabularyRepositoryRecords>({ name })
    try { report = await stagePlan(repo, plan) }
    finally { repo.close() }
  } catch (error) { originalError = error }
  // Only the randomly allocated database for this explicit rehearsal.
  // Never delete, clear or modify an existing production database.
  try { await deleteRehearsal(name) }
  catch (cleanupError) {
    throw new Error('Temporary rehearsal cleanup failed for ' + name + ': ' + String(cleanupError) +
      (originalError === undefined ? '' : '; original error: ' + String(originalError)), { cause: cleanupError })
  }
  if (!report) throw originalError
  return report
}
