import { REPOSITORY_STORES } from '../../../shared/storage/repository/contracts'
import type { RepositoryStore } from '../../../shared/storage/repository/contracts'
import { encodeRecord } from '../../../shared/storage/repository/indexeddb/records'
import type { StoredRecord } from '../../../shared/storage/repository/indexeddb/records'
import { INDEXES, PRIMARY_KEY, DATABASE_VERSION } from '../../../shared/storage/repository/indexeddb/schema'
import { membershipRecordId } from '../../../shared/storage/repository/validation'
import { DEFAULT_DAILY_LIMITS } from '../../../shared/study/scheduling'
import { dailyBucket, localReviewDay } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import type { DailyUsage } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import type { VocabularyRepositoryRecords } from '../storage/migration/vocabularyMigration'
import { projectVocabularyCard } from '../storage/migration/vocabularyMigration'
import { visitVocabularyFixtureCards } from './vocabularyFixture'

export const CAPACITY_SCOPE = { collectionId: 'local-user', feature: 'vocabulary' }
export const CAPACITY_SEED = 42
export const CAPACITY_CASES = [
  ...[100, 1000, 5000, 10000].map(size => ({ size, history: 5, distribution: 'uniform' as const })),
  ...[100, 500, 1000, 2500, 5000, 10000].flatMap(size => [0, 5, 10, 25, 50, 100].map(history => ({ size, history, distribution: 'exact' as const })))
]
export type CapacityCase = typeof CAPACITY_CASES[number]
type Size = { utf8Bytes: number; utf16CodeUnits: number }
const encoder = new TextEncoder()
const empty = (): Size => ({ utf8Bytes: 0, utf16CodeUnits: 0 })
function add(target: Size, value: Size) { target.utf8Bytes += value.utf8Bytes; target.utf16CodeUnits += value.utf16CodeUnits }
function measure(value: string): Size { return { utf8Bytes: encoder.encode(value).length, utf16CodeUnits: value.length } }
function json(value: unknown): Size { return measure(JSON.stringify(value)) }
function sum(...sizes: Size[]): Size { const total = empty(); for (const s of sizes) add(total, s); return total }
function times(value: Size, n: number): Size { return { utf8Bytes: value.utf8Bytes * n, utf16CodeUnits: value.utf16CodeUnits * n } }
function keyBytes(row: StoredRecord, paths: readonly string[]) {
  const parts = paths.map(path => path.split('.').reduce<unknown>((value, k) => (value as Record<string, unknown>)[k], row))
  if (parts.some(part => part === undefined || part === null)) throw new Error('Missing index key component')
  return json(parts)
}
function storeMetrics() { return { records: 0, envelope: empty(), primaryKeyJson: empty(), secondaryEntries: 0, secondaryKeyJson: empty() } }

/** Metadata model: one UUID revision, initial migration receipt and optionally
 * one UUID operation receipt per historical encounter. Digests and UUIDs have
 * production lengths, not actual generated values. No guessed engine overhead. */
export function capacityMetadata(historyRecords: number) {
  if (!Number.isSafeInteger(historyRecords) || historyRecords < 0) throw new Error('Invalid receipt count')
  const { collectionId: c, feature: f } = CAPACITY_SCOPE
  const revision = '00000000-0000-4000-8000-000000000000', digest = '0'.repeat(64)
  const initialId = 'legacy-migration:' + digest
  const revisionRow = json({ c, f, revision })
  const initialReceipt = json({ c, f, i: initialId, digest, revision })
  const ordinaryReceipt = json({ c, f, i: revision, digest, revision })
  const single = sum(revisionRow, initialReceipt)
  return {
    revisionRow, initialReceipt, ordinaryReceipt,
    stagedOnly: { receipts: 1, envelope: single, primaryKeyJson: sum(json([c,f]), json([c,f,initialId])) },
    oneReceiptPerReview: { receipts: 1 + historyRecords, envelope: sum(single, times(ordinaryReceipt, historyRecords)), primaryKeyJson: sum(json([c,f]), json([c,f,initialId]), times(json([c,f,revision]), historyRecords)) }
  }
}

/** Same fixture and optional daily metadata model as 4A. Streams cards.
 * All byte figures are lengths of JSON representations, not IndexedDB disk I/O.
 * Keys are reported separately because their bytes already occur in envelopes. */
export function measureIndexedDbCapacity({ size, history, distribution }: CapacityCase, seed = CAPACITY_SEED) {
  const stores = Object.fromEntries(REPOSITORY_STORES.map(store => [store, storeMetrics()])) as Record<RepositoryStore, ReturnType<typeof storeMetrics>>
  const verboseReviewEnvelope = empty(), legacyCardJson = empty(), legacyHistory = empty()
  const reviewDays: Record<string, DailyUsage> = {}
  let cardPosition = 0
  function consume<K extends RepositoryStore>(store: K, record: VocabularyRepositoryRecords[K]) {
    const stored = encodeRecord(CAPACITY_SCOPE, store, record)
    const metric = stores[store]
    metric.records++
    add(metric.envelope, json(stored))
    add(metric.primaryKeyJson, keyBytes(stored, PRIMARY_KEY))
    for (const paths of Object.values(INDEXES[store])) {
      metric.secondaryEntries++
      add(metric.secondaryKeyJson, keyBytes(stored, paths))
    }
    if (store === 'reviewHistory') {
      const d = { ...record }
      Reflect.deleteProperty(d, 'id')
      add(verboseReviewEnvelope, json({ c: stored.c, f: stored.f, i: stored.i, d }))
    }
  }
  const { words, folderData } = visitVocabularyFixtureCards({ size, history, seed, historyDistribution: distribution }, card => {
    if (cardPosition) add(legacyCardJson, measure(','))
    const full = json(card), without = json({ ...card, history: [] })
    add(legacyCardJson, full)
    add(legacyHistory, { utf8Bytes: full.utf8Bytes - without.utf8Bytes, utf16CodeUnits: full.utf16CodeUnits - without.utf16CodeUnits })
    consume('cards', projectVocabularyCard(card, cardPosition++))
    for (const [sequence, event] of card.history.entries()) {
      consume('reviewHistory', { ...event, cardId: card.id, sequence })
      const bucket = event.mode === 'scheduled' && event.stageBefore ? dailyBucket(event.stageBefore) : null
      if (bucket) (reviewDays[localReviewDay(event.timestamp)] ??= { newCards: 0, reviewCards: 0 })[bucket]++
    }
  })
  words.forEach((word, position) => consume('entries', { ...word, position }))
  folderData.folders.forEach((folder, position) => consume('folders', { ...folder, position }))
  folderData.memberships.forEach(({ wordId, folderId }, position) => consume('folderMemberships', { id: membershipRecordId(wordId, folderId), entryId: wordId, folderId, position }))
  for (const [id, usage] of Object.entries(reviewDays)) consume('dailyUsage', { id, ...usage })
  // The extra vocabulary settings presence bit is part of the actual encoded shape.
  const settings = { id: 'study' as const, dailyLimits: DEFAULT_DAILY_LIMITS, reviewDaysPresent: true }
  consume('settings', settings)
  const legacyBase = sum(measure('{"version":3,"words":[],"cards":[]}'), measure(JSON.stringify(words).slice(1,-1)), legacyCardJson, json(folderData))
  const legacyWithDailyMetadata = sum(legacyBase, measure(',' + JSON.stringify({ dailyLimits: DEFAULT_DAILY_LIMITS, reviewDays }).slice(1,-1)))
  const domainEnvelopes = sum(...Object.values(stores).map(s => s.envelope))
  const historyRecords = stores.reviewHistory.records
  const metadata = capacityMetadata(historyRecords)
  return {
    size, history, distribution, seed, databaseVersion: DATABASE_VERSION, historyRecords,
    stores, legacyBase, legacyWithDailyMetadata, legacyHistory, verboseReviewEnvelope,
    compactReviewEnvelope: stores.reviewHistory.envelope,
    domainEnvelopes, primaryKeyJson: sum(...Object.values(stores).map(s => s.primaryKeyJson)),
    secondaryKeyJson: sum(...Object.values(stores).map(s => s.secondaryKeyJson)),
    secondaryEntries: Object.values(stores).reduce((n,s) => n+s.secondaryEntries,0),
    metadata,
    stagedEnvelopeTotal: sum(domainEnvelopes, metadata.stagedOnly.envelope),
    reviewReceiptScenarioEnvelopeTotal: sum(domainEnvelopes, metadata.oneReceiptPerReview.envelope)
  }
}
