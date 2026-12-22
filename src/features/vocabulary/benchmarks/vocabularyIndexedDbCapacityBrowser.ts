import { REPOSITORY_STORES } from '../../../shared/storage/repository/contracts'
import { openIndexedDbRepository } from '../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { DATABASE_VERSION, RECEIPT_STORE, REVISION_STORE } from '../../../shared/storage/repository/indexeddb/schema'
import { idbRequest, transact } from '../../../shared/storage/repository/indexeddb/transactions'
import { requestDigest } from '../../../shared/storage/repository/indexeddb/requestDigest'
import { DEFAULT_DAILY_LIMITS } from '../../../shared/study/scheduling'
import { dailyBucket, localReviewDay } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import type { DailyUsage } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import { projectVocabularyRecords } from '../storage/migration/vocabularyMigration'
import type { VocabularyMigrationPlan, VocabularyRepositoryRecords } from '../storage/migration/vocabularyMigration'
import { stagePlan, verifyVocabularyPlan } from '../storage/migration/stageVocabularyMigration'
import { createVocabularyFixture } from './vocabularyFixture'
import { CAPACITY_SCOPE, CAPACITY_SEED, measureIndexedDbCapacity } from './vocabularyIndexedDbCapacity'
import type { CapacityCase } from './vocabularyIndexedDbCapacity'

const PREFIX = 'japanese-study-f7c6a-capacity-'
export const BROWSER_CASES: readonly CapacityCase[] = [
  { size: 100, history: 0, distribution: 'exact' },
  { size: 100, history: 5, distribution: 'exact' },
  { size: 500, history: 5, distribution: 'exact' },
  { size: 1000, history: 5, distribution: 'exact' }
]
const origin = 'http://127.0.0.1:5180'
async function estimate() {
  try {
    const value = await navigator.storage?.estimate()
    return { usage: value?.usage ?? null, quota: value?.quota ?? null }
  } catch { return { usage: null, quota: null } }
}
function delta(a: Awaited<ReturnType<typeof estimate>>, b: Awaited<ReturnType<typeof estimate>>) {
  return a.usage === null || b.usage === null ? null : b.usage - a.usage
}
function deleteTestDatabase(name: string) {
  if (!name.startsWith(PREFIX)) throw new Error('Refusing to delete non-benchmark database')
  return new Promise<void>((resolve,reject) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Benchmark database cleanup blocked: ' + name))
  })
}
/** Read only the two internal stores of the randomly allocated database. */
async function inspectMetadata(name: string) {
  if (!name.startsWith(PREFIX)) throw new Error('Refusing to inspect non-benchmark database')
  const db = await idbRequest(indexedDB.open(name, DATABASE_VERSION))
  try {
    return await transact(db,[RECEIPT_STORE,REVISION_STORE],'readonly',async tx => {
      const receipts = await idbRequest(tx.objectStore(RECEIPT_STORE).getAll())
      const revisions = await idbRequest(tx.objectStore(REVISION_STORE).getAll())
      const enc = new TextEncoder()
      return { receiptCount: receipts.length, revisionCount: revisions.length,
        receiptEnvelopeUtf8Bytes: receipts.reduce((n,row) => n+enc.encode(JSON.stringify(row)).length,0),
        revisionEnvelopeUtf8Bytes: revisions.reduce((n,row) => n+enc.encode(JSON.stringify(row)).length,0) }
    })
  } finally { db.close() }
}
async function runCase(options: CapacityCase) {
  const before = await estimate()
  // A conservative gate, not a quota guarantee. No attempts to fill storage.
  if (before.usage !== null && before.quota !== null && before.quota-before.usage < 64*1048576) throw new Error('Less than 64 MiB estimated headroom; stopped without creating a test database.')
  const modeled = measureIndexedDbCapacity(options)
  const { data, folderData } = createVocabularyFixture({ size: options.size, history: options.history, seed: CAPACITY_SEED, historyDistribution: options.distribution })
  const reviewDays: Record<string, DailyUsage> = {}
  for (const card of data.cards) for (const e of card.history) {
    const bucket = e.mode === 'scheduled' && e.stageBefore ? dailyBucket(e.stageBefore) : null
    if (bucket) (reviewDays[localReviewDay(e.timestamp)] ??= {newCards:0,reviewCards:0})[bucket]++
  }
  const records = projectVocabularyRecords({ ...data, dailyLimits: DEFAULT_DAILY_LIMITS, reviewDays }, folderData)
  const counts = Object.fromEntries(REPOSITORY_STORES.map(store => [store,records[store].length])) as VocabularyMigrationPlan['counts']
  if (REPOSITORY_STORES.some(store => counts[store] !== modeled.stores[store].records)) throw new Error('Fixture/model record counts differ')
  const plan: VocabularyMigrationPlan = { records, counts, normalizations: [], sourceDigest: await requestDigest(JSON.stringify(options)) }
  const name = PREFIX+crypto.randomUUID()
  let result
  try {
    const repo = await openIndexedDbRepository<VocabularyRepositoryRecords>({ name })
    try {
      const emptySchema = await estimate()
      const receipt = await stagePlan(repo,plan,CAPACITY_SCOPE)
      const staged = await estimate()
      const stagedMetadata = await inspectMetadata(name)
      if (stagedMetadata.receiptCount !== 1 || stagedMetadata.revisionCount !== 1 ||
          stagedMetadata.receiptEnvelopeUtf8Bytes+stagedMetadata.revisionEnvelopeUtf8Bytes !== modeled.metadata.stagedOnly.envelope.utf8Bytes) throw new Error('Staged metadata differs from capacity model')
      // Controlled metadata growth on the smallest history-free fixture.
      // 100 real replacements alternate settings; final content equals baseline.
      const operations = options.size === 100 && options.history === 0 ? 100 : 0
      let revision = receipt.revision
      for (let i=0;i<operations;i++) {
        const current = { ...records.settings[0], dailyLimits: i%2 === 0 ? { ...DEFAULT_DAILY_LIMITS, newCards: 1 } : DEFAULT_DAILY_LIMITS }
        revision = (await repo.commit({scope:CAPACITY_SCOPE,expectedRevision:revision,operationId:crypto.randomUUID(),mutations:[{store:'settings',kind:'replace',record:current}]})).revision
      }
      await verifyVocabularyPlan(repo,plan,CAPACITY_SCOPE,revision)
      const finalMetadata = await inspectMetadata(name)
      if (finalMetadata.receiptCount !== 1+operations || finalMetadata.revisionCount !== 1 ||
          finalMetadata.receiptEnvelopeUtf8Bytes !== stagedMetadata.receiptEnvelopeUtf8Bytes+operations*modeled.metadata.ordinaryReceipt.utf8Bytes) throw new Error('Receipt count/bytes differ from capacity model')
      const afterOperations = await estimate()
      result = { options, counts, modeled, estimates: {before,emptySchema,staged,afterOperations}, deltas: {emptySchema:delta(before,emptySchema),stagedFromBefore:delta(before,staged),stagedFromEmptySchema:delta(emptySchema,staged),receiptExperiment:delta(staged,afterOperations)}, stagedMetadata,finalMetadata,operations, verified:true }
    } finally { repo.close() }
  } finally { await deleteTestDatabase(name) }
  return { ...result!, afterCleanup: await estimate(), cleanupSucceeded: true }
}

export async function runBrowserCapacityAudit(onProgress: (message: string) => void) {
  if (location.origin !== origin) throw new Error('Run on the dedicated benchmark origin ' + origin)
  if (!navigator.locks || !globalThis.crypto?.randomUUID) throw new Error('Secure browser context with Web Locks required')
  return navigator.locks.request('japanese-study-f7c6a-capacity', { ifAvailable: true }, async lock => {
    if (!lock) throw new Error('Another capacity run is active on this origin.')
    const report = { schemaVersion: 1, kind: 'isolated-browser-capacity', generatedAt: new Date().toISOString(), seed:CAPACITY_SEED,
      origin:location.origin, runtime:{userAgent:navigator.userAgent, timezone:Intl.DateTimeFormat().resolvedOptions().timeZone}, datasets: [] as Awaited<ReturnType<typeof runCase>>[], error: null as string|null }
    for (const options of BROWSER_CASES) {
      onProgress(`Running ${options.size} words / ${options.history} reviews per card…`)
      try { report.datasets.push(await runCase(options)) }
      catch (error) { report.error = String(error); break }
    }
    return report
  })
}
