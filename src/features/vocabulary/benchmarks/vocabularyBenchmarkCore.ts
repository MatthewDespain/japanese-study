import { createVocabularyStudyMemo } from '../study/adapters/vocabularyStudyMemo'
import { createVocabularyEligibilityReader } from '../study/review/vocabularyEligibilitySnapshot'
import { compareVocabularyMeaning } from '../library/utils/vocabularySort'
import type { BenchmarkAdapter, BenchmarkOperation } from '../../../shared/benchmarks/fixtureRandom'
import { fixtureRandom } from '../../../shared/benchmarks/fixtureRandom'
import { createRevisionedStore } from '../../../shared/storage/revisionedStore'
import { getLibraryPage } from '../../../shared/library/pagination'
import { sortLibraryEntries } from '../../../shared/library/view'
import { emptyRowSelection, selectAllVisibleRows } from '../../../shared/library/rowSelection'
import { summarizeCardSort, compareOptionalNumber } from '../../../shared/study/metadata/cardSortSummary'
import { orderStudyCards } from '../../../shared/study/engine/queue'
import { createStudySession, navigateStudySession } from '../../../shared/study/engine/session'
import { retryStudyPool } from '../../../shared/study/engine/retry'
import { matchesTypedAnswer } from '../../../shared/study/engine/typedAnswer'
import { inspectVocabularyIntegrity } from '../diagnostics/vocabularyDiagnostics'
import { buildVocabularyFolderDisplay } from '../folders/utils/vocabularyFolderDisplay'
import { getSelectedFolderWords } from '../folders/utils/vocabularyFolderMembership'
import { applyVocabularyDeletion, planBulkDeletion } from '../library/utils/bulkVocabularyDeletion'
import { createVocabularyQuestionBuilder } from '../study/adapters/vocabularyMultipleChoice'
import { getVocabularyReviewCounts } from '../study/adapters/vocabularyReviewCounts'
import { getVocabularyReviewPool, getVocabularyReviewForecast, getVocabularyReviewForecastSnapshot } from '../study/adapters/vocabularyReviewPool'
import { getVocabularyStudyPool } from '../study/adapters/vocabularyStudyPool'
import { defaults, directions } from '../study/adapters/vocabularyStudyPreferences'
import { applyVocabularyReview, countEligibleVocabularyReviews, eligibleVocabularyReviews, previewVocabularyReview, undoVocabularyReview } from '../study/review/vocabularyReview'
import type { VocabularyData } from '../types/vocab'
import { createVocabularyFixture, summarizeVocabularyFixture } from './vocabularyFixture'
import type { VocabularyFixture } from './vocabularyFixture'

export function coreOperations({ data, folderData, nodes, now, seed }: VocabularyFixture): BenchmarkOperation[] {
  const { words, cards } = data
  const { memberships } = folderData
  const selectedFolderIds = nodes.map(node => node.id)
  const selection = { nodes, memberships, selectedFolderIds, now, settings: { ...defaults, directions } }
  const wordIds = words.map(word => word.id)
  const selected = new Set(wordIds)
  const cardIds = cards.map(card => card.id)
  const retryIds = cardIds.filter((_, i) => i % 10 === 0)
  const session = { ...createStudySession(cardIds), currentId: cardIds[Math.floor(cardIds.length / 2)] }
  const active = eligibleVocabularyReviews(data, now)[0]
  if (!active) throw new Error('Benchmark fixture has no eligible card')
  const preview = previewVocabularyReview(data, active.id, now)
  const rated = applyVocabularyReview(data, preview, 'good', now, 'benchmark-next-review')
  const encoded = JSON.stringify(data)
  // A private in-memory backend, deliberately not browser localStorage.
  let raw = encoded
  const store = createRevisionedStore<VocabularyData>({ key: 'benchmark-only', createEmpty: () => ({ version: 3, words: [], cards: [] }), decode: text => JSON.parse(text) as VocabularyData, getStorage: () => ({ getItem: () => raw, setItem: (_key, value) => { raw = value } }) })
  const deletion = { selectedIds: wordIds.slice(0, 1000), words, cards, nodes, memberships }
  const plan = planBulkDeletion(deletion)
  const eligibilityReader = createVocabularyEligibilityReader()
  const initialEligibility = eligibilityReader(data, now)
  const warmAt = Math.min(now + 1000, initialEligibility.nextAt - 1)
  // Explicitly populate this fixture's independent cache even with zero runner warmups.
  const buildQuestion = createVocabularyQuestionBuilder()
  buildQuestion(words[0], 'japanese-recall', words, selected, fixtureRandom(seed))
  const replacementWords = words.map((word, i) => i === 1 ? { ...word, meaning: `${word.meaning}; benchmark edit` } : word)
  const memo = createVocabularyStudyMemo()
  const scope = { nodes, memberships, selectedFolderIds, settings: selection.settings }
  const input = { ...scope, data }
  const snap = memo.eligible(data, now)
  memo.practice(words, cards, scope)
  memo.pool(input, snap)
  memo.counts(words, nodes, memberships, snap.cards)
  memo.display(words, nodes, memberships)
  memo.forecast(input, now)
  const forecastAt = Math.min(now + 1000, getVocabularyReviewForecastSnapshot(data, selection).nextAt - 1)
  const changedMemo = createVocabularyStudyMemo()
  const operations: BenchmarkOperation[] = [
    { name: 'Practice derived pool unchanged', group: 'study', run: () => memo.practice(words, cards, scope) },
    { name: 'Review pool unchanged snapshot', group: 'study', run: () => memo.pool(input, snap) },
    { name: 'Review folder counts unchanged snapshot', group: 'study', run: () => memo.counts(words, nodes, memberships, snap.cards) },
    { name: 'Study folder display unchanged', group: 'study', run: () => memo.display(words, nodes, memberships) },
    { name: 'Review forecast unchanged tick', group: 'study', run: () => memo.forecast(input, forecastAt) },
    { name: 'Review pool changed selection', group: 'study', run: () => changedMemo.pool({ ...input, selectedFolderIds: selectedFolderIds.slice(0, Math.ceil(selectedFolderIds.length / 2)) }, snap) },
    { name: 'Review pool changed data', group: 'study', run: () => { const updated = { ...input, data: { ...rated.data } }; return changedMemo.pool(updated, changedMemo.eligible(updated.data, now)) } },
    { name: 'folder selection (all)', group: 'library', expensive: true, run: () => getSelectedFolderWords(selectedFolderIds, nodes, words, memberships) },
    { name: 'folder display index', group: 'library', run: () => buildVocabularyFolderDisplay(words, nodes, memberships) },
    { name: 'sort English meanings', group: 'library', run: () => sortLibraryEntries(words, 'asc', compareVocabularyMeaning) },
    { name: 'sort next review (including summaries)', group: 'library', run: () => { const summaries = summarizeCardSort(cards, card => card.wordId, card => card.dueAt, card => card.interval); return [...words].sort((a, b) => compareOptionalNumber(summaries.get(a.id)?.nextReview, summaries.get(b.id)?.nextReview, 'asc')) } },
    { name: 'paginate precomputed entries', group: 'library', run: () => getLibraryPage(words, 10, 50) },
    { name: 'select all visible rows', group: 'library', run: () => selectAllVisibleRows(emptyRowSelection(), selected, wordIds) },
    { name: 'bulk deletion plan (up to 1000)', group: 'library', run: () => planBulkDeletion(deletion) },
    { name: 'bulk deletion apply (up to 1000)', group: 'library', run: () => applyVocabularyDeletion(data, plan) },
    { name: 'Practice pool (all folders, both directions)', group: 'study', expensive: true, run: () => getVocabularyStudyPool({ ...selection, words, cards, mode: 'practice' }) },
    { name: 'shuffle card IDs', group: 'study', run: () => orderStudyCards(cards, card => card.id, { shuffle: true, random: fixtureRandom(seed) }) },
    { name: 'navigate from middle of queue', group: 'study', run: () => navigateStudySession(session, 1) },
    { name: 'MCQ generation (Japanese recall)', group: 'study', run: () => buildQuestion(words[0], 'japanese-recall', words, selected, fixtureRandom(seed)) },
    { name: 'MCQ generation (English recall)', group: 'study', run: () => buildQuestion(words[0], 'english-recall', words, selected, fixtureRandom(seed)) },
    { name: 'MCQ cold generation (Japanese recall)', group: 'study', run: () => createVocabularyQuestionBuilder()(words[0], 'japanese-recall', words, selected, fixtureRandom(seed)) },
    { name: 'MCQ cold generation (English recall)', group: 'study', run: () => createVocabularyQuestionBuilder()(words[0], 'english-recall', words, selected, fixtureRandom(seed)) },
    { name: 'MCQ generation after single entry replacement', group: 'study', run: () => {
      // A fresh replacement each repetition; the rest of the collection stays warm.
      const edited = replacementWords.map((word, i) => i === 1 ? { ...word } : word)
      return buildQuestion(edited[0], 'japanese-recall', edited, selected, fixtureRandom(seed))
    } },
    { name: 'typed exact-match validation', group: 'study', run: () => matchesTypedAnswer(words[0].japanese, [words[0].japanese]) },
    { name: 'retry pool (10 percent)', group: 'study', run: () => retryStudyPool(cardIds, retryIds) },
    { name: 'Review eligibility snapshot cold', group: 'study', run: () => createVocabularyEligibilityReader()(data, now) },
    { name: 'Review eligibility unchanged tick', group: 'study', run: () => eligibilityReader(data, warmAt) },
    { name: 'Review eligibility scan', group: 'study', run: () => countEligibleVocabularyReviews(data, now) },
    { name: 'Review folder counts', group: 'study', run: () => getVocabularyReviewCounts(data, nodes, memberships, now) },
    { name: 'Review pool (all folders)', group: 'study', expensive: true, run: () => { const result = getVocabularyReviewPool(data, selection); if (result.error) throw new Error(result.error); return result.cards } },
    { name: 'Review forecast', group: 'study', expensive: true, run: () => getVocabularyReviewForecast(data, selection) },
    { name: 'Review rating preview', group: 'study', run: () => previewVocabularyReview(data, active.id, now) },
    { name: 'Review rating calculation (no write)', group: 'study', run: () => applyVocabularyReview(data, preview, 'good', now, 'benchmark-next-review') },
    { name: 'Review Undo calculation (no write)', group: 'study', run: () => undoVocabularyReview(rated.data, rated.undo) },
    { name: 'JSON serialize vocabulary', group: 'storage', run: () => JSON.stringify(data) },
    { name: 'JSON parse vocabulary', group: 'storage', run: () => JSON.parse(encoded) },
    { name: 'JSON serialize folders', group: 'storage', run: () => JSON.stringify(folderData) },
    { name: 'rating revision commit (memory backend)', group: 'storage', run: () => { raw = encoded; return store.commit(rated.data, encoded) } },
    { name: 'integrity diagnostics', group: 'integrity', run: () => { const report = inspectVocabularyIntegrity(data, folderData); if (report.failed) throw new Error('Synthetic fixture failed integrity checks'); return report } },
  ]
  return operations
}

export const vocabularyCoreBenchmark: BenchmarkAdapter<VocabularyFixture> = {
  name: 'vocabulary', create: createVocabularyFixture, operations: coreOperations,
  summarize: summarizeVocabularyFixture, collections: fixture => ({ vocabulary: fixture.data, folders: fixture.folderData }),
}
