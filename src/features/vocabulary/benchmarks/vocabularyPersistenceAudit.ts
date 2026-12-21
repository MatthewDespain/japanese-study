import { createRevisionedStore, StorageConflictError } from '../../../shared/storage/revisionedStore'
import { createVocabularyFixture } from './vocabularyFixture'
import { eligibleVocabularyReviews, previewVocabularyReview, applyVocabularyReview, undoVocabularyReview } from '../study/review/vocabularyReview'
import type { VocabularyData } from '../types/vocab'

const bytes = (raw: string) => new TextEncoder().encode(raw).length
export function createMeasuredStorage(initial: Record<string, string>) {
  const values = new Map(Object.entries(initial))
  const stats = { reads: 0, writes: 0, readCodeUnits: 0, writtenCodeUnits: 0 }
  return {
    stats,
    reset() { Object.assign(stats, { reads: 0, writes: 0, readCodeUnits: 0, writtenCodeUnits: 0 }) },
    seed(key: string, value: string) { values.set(key, value) },
    peek(key: string) { return values.get(key) ?? null },
    getItem(key: string) { const raw = values.get(key) ?? null; stats.reads++; stats.readCodeUnits += raw?.length ?? 0; return raw },
    setItem(key: string, value: string) { stats.writes++; stats.writtenCodeUnits += value.length; values.set(key, value) },
  }
}

export function measurePersistence(size: number, history: number, runs = 10, warmups = 2, decode?: (raw: string) => VocabularyData) {
  if (!Number.isSafeInteger(size) || size < 1 || size > 10000 || !Number.isSafeInteger(history) || history < 0 || history > 25 || size * 2 * history > 500000) throw new RangeError('Persistence fixture exceeds limits')
  if (!Number.isSafeInteger(runs) || runs < 1 || runs > 100 || !Number.isSafeInteger(warmups) || warmups < 0 || warmups > 20) throw new RangeError('Invalid repetitions')
  const { data, folderData, now } = createVocabularyFixture({ size, seed: 42, history, historyDistribution: 'exact' })
  const raw = JSON.stringify(data), folderRaw = JSON.stringify(folderData)
  const key = 'benchmark-vocabulary', folderKey = 'benchmark-folders'
  const storage = createMeasuredStorage({ [key]: raw, [folderKey]: folderRaw })
  const store = createRevisionedStore({ key, createEmpty: () => data, decode: decode ?? (text => JSON.parse(text) as VocabularyData), getStorage: () => storage })
  const active = eligibleVocabularyReviews(data, now)[0]
  if (!active) throw new Error('No eligible benchmark card')
  const preview = previewVocabularyReview(data, active.id, now)
  const rate = () => applyVocabularyReview(data, preview, 'good', now, 'audit-next-review')
  const rated = rate(), ratedRaw = JSON.stringify(rated.data)
  const undone = undoVocabularyReview(rated.data, rated.undo), undoneRaw = JSON.stringify(undone)
  const editedWord = { ...data.words[0], meaning: data.words[0].meaning + '; audit edit', updatedAt: now }
  const edited = { ...data, words: [editedWord, ...data.words.slice(1)] }
  const editedRaw = JSON.stringify(edited)
  // Prepared batch isolates persistence, not import validation or React callbacks.
  const batch = createVocabularyFixture({ size: 100, seed: 43, history: 0 })
  const addedWords = batch.data.words.map(w => ({ ...w, id: 'audit-import-' + w.id, japanese: w.japanese + '追加' }))
  const addedCards = batch.data.cards.map(c => ({ ...c, id: 'audit-import-' + c.id, wordId: 'audit-import-' + c.wordId }))
  const imported = { ...data, words: [...data.words, ...addedWords], cards: [...data.cards, ...addedCards] }
  const importedRaw = JSON.stringify(imported)
  const addedMemberships = addedWords.map(w => ({ wordId: w.id, folderId: folderData.folders[0].id }))
  const importedFolders = { ...folderData, memberships: [...folderData.memberships, ...addedMemberships] }
  const importedFolderRaw = JSON.stringify(importedFolders)
  const folderStore = createRevisionedStore({ key: folderKey, createEmpty: () => folderData, decode: text => JSON.parse(text) as typeof folderData, getStorage: () => storage })
  const logicalRate = bytes(JSON.stringify(rated.undo.after)) + bytes(JSON.stringify(rated.data.reviewDays?.[rated.undo.day]))
  const logicalUndo = bytes(JSON.stringify(rated.undo.before)) + bytes(JSON.stringify(undone.reviewDays?.[rated.undo.day]))
  type Op = { name: string; run: () => unknown; initial?: string; expected?: string; expectedFolder?: string; logical?: number }
  const ops: Op[] = [
    { name: 'serialize snapshot', run: () => JSON.stringify(data) },
    { name: 'parse snapshot', run: () => JSON.parse(raw) },
    { name: decode ? 'production load and decode' : 'load and parse (core)', run: () => store.loadSnapshot() },
    { name: 'revision read and equality (same reference)', run: () => store.readRevision() === raw },
    { name: 'rating calculation', run: rate },
    { name: 'rating commit', run: () => store.commit(rated.data, raw), expected: ratedRaw, logical: logicalRate },
    { name: 'rating calculation and commit', run: () => { const next = applyVocabularyReview(data, previewVocabularyReview(data, active.id, now), 'good', now, 'audit-next-review'); return store.commit(next.data, raw) }, expected: ratedRaw, logical: logicalRate },
    { name: 'Undo calculation and commit', initial: ratedRaw, run: () => store.commit(undoVocabularyReview(rated.data, rated.undo), ratedRaw), expected: undoneRaw, logical: logicalUndo },
    { name: 'single vocabulary edit commit', run: () => store.commit(edited, raw), expected: editedRaw, logical: bytes(JSON.stringify(editedWord)) },
    { name: 'prepared batch import commit (100 words, custom memberships)', run: () => { folderStore.save(importedFolders); return store.commit(imported, raw) }, expected: importedRaw, expectedFolder: importedFolderRaw, logical: bytes(JSON.stringify(addedWords)) + bytes(JSON.stringify(addedCards)) + bytes(JSON.stringify(addedMemberships)) },
    { name: 'stale revision rejection', run: () => { try { store.commit(edited, 'stale') } catch (e) { if (e instanceof StorageConflictError) return; throw e } throw new Error('Expected conflict') } },
  ]
  const operations = ops.map(op => {
    const samples: number[] = []
    for (let i = -warmups; i < runs; i++) {
      storage.seed(key, op.initial ?? raw); storage.seed(folderKey, folderRaw); storage.reset()
      const start = performance.now(); op.run(); const elapsed = performance.now() - start
      if (storage.peek(key) !== (op.expected ?? op.initial ?? raw) || storage.peek(folderKey) !== (op.expectedFolder ?? folderRaw)) throw new Error('Unexpected persistence outcome: ' + op.name)
      if (i >= 0) samples.push(elapsed)
    }
    const sorted = [...samples].sort((a,b) => a-b)
    const middle = Math.floor(runs / 2)
    const writtenUtf8 = (op.expected ? bytes(op.expected) : 0) + (op.expectedFolder ? bytes(op.expectedFolder) : 0)
    return { name: op.name, samples, medianMs: runs % 2 ? sorted[middle] : (sorted[middle-1]+sorted[middle])/2, p95Ms: sorted[Math.ceil(runs*.95)-1], ...storage.stats, writtenUtf8, logicalPayloadUtf8: op.logical ?? null, amplification: op.logical ? writtenUtf8/op.logical : null }
  })
  if (JSON.stringify(data) !== raw || JSON.stringify(folderData) !== folderRaw) throw new Error('Fixture mutated')
  return { size, history, historyRecords: size*2*history, vocabularyUtf8: bytes(raw), vocabularyCodeUnits: raw.length, folderUtf8: bytes(folderRaw), profile: decode ? 'production-decode' : 'core', operations }
}
