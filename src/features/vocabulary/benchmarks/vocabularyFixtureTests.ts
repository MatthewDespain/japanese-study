import { fixtureRandom } from '../../../shared/benchmarks/fixtureRandom'
import { inspectVocabularyIntegrity } from '../diagnostics/vocabularyDiagnostics'
import { eligibleVocabularyReviews, vocabularySchedulingState } from '../study/review/vocabularyReview'
import { createVocabularyFixture, summarizeVocabularyFixture } from './vocabularyFixture'
import { coreOperations } from './vocabularyBenchmarkCore'

export function runVocabularyFixtureTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error('FAIL: ' + label) }
  }
  function throws(run: () => unknown) { try { run(); return false } catch { return true } }
  const options = { size: 100, seed: 42, history: 5 }
  const fixture = createVocabularyFixture(options)
  const { data, folderData, now } = fixture
  const summary = summarizeVocabularyFixture(fixture)
  const same = createVocabularyFixture(options)
  const other = createVocabularyFixture({ ...options, seed: 43 })
  check('Deterministic random seed', fixtureRandom(42)() === fixtureRandom(42)())
  check('Seed validation', throws(() => fixtureRandom(-1)))
  check('Identical input regenerates exact fixture', JSON.stringify(same) === JSON.stringify(fixture))
  check('Different seed changes fixture', JSON.stringify(other) !== JSON.stringify(fixture))
  check('Exact word/card totals', data.words.length === 100 && data.cards.length === 200)
  check('Unique spellings and IDs', new Set(data.words.map(word => word.japanese)).size === 100 && new Set(data.cards.map(card => card.id)).size === 200)
  check('Folder overlaps exist', data.words.some(word => folderData.memberships.filter(m => m.wordId === word.id).length > 1))
  check('Integrity diagnostics pass', inspectVocabularyIntegrity(data, folderData).failed === 0)
  check('All scheduling stages represented', Object.values(summary.stages).every(count => count > 0))
  check('Scheduling state valid', data.cards.every(card => vocabularySchedulingState(card).dueAt === card.dueAt))
  check('History and counters consistent', data.cards.every(card => card.history.length === card.totalReviews && card.totalReviews === card.correctReviews + card.incorrectReviews && card.scheduling?.reviewCount === card.totalReviews))
  check('Historical records chronological and before now', data.cards.every(card => card.history.every((record, i) => record.timestamp <= now && (!i || record.timestamp >= card.history[i-1].timestamp))))
  check('Due offsets and latest history coherent', data.cards.every(card => !card.history.length || card.dueAt === card.history.at(-1)!.timestamp + card.interval * 60000))
  check('History count bounded and summarized', data.cards.every(card => card.history.length <= 5) && summary.historyRecords === data.cards.reduce((sum, card) => sum + card.history.length, 0))
  check('Flags and suspension generated', summary.flagged > 0 && summary.suspended > 0)
  check('Future and due cards present', summary.dueBeforeEligibility > 0 && summary.dueBeforeEligibility < data.cards.length)
  check('Eligibility excludes suspended and future cards', eligibleVocabularyReviews(data, now).every(card => !card.suspended && card.dueAt <= now))
  const zero = createVocabularyFixture({ size: 1, seed: 1, history: 0 })
  check('Zero-history fixtures supported', zero.data.cards.every(card => card.history.length === 0 && card.scheduling?.stage === 'new'))
  check('Single-entry fixture has eligible card', eligibleVocabularyReviews(zero.data, zero.now).length > 0)
  check('Invalid sizes rejected', throws(() => createVocabularyFixture({ ...options, size: 0 })) && throws(() => createVocabularyFixture({ ...options, size: 50001 })))
  check('History memory bound', throws(() => createVocabularyFixture({ ...options, size: 50000, history: 100 })))
  const before = JSON.stringify(fixture)
  const operations = coreOperations(fixture)
  check('Unique operation names', new Set(operations.map(op => op.name)).size === operations.length)
  check('Core operations execute', operations.every(op => { try { op.run(); return true } catch (error) { console.error(op.name, error); return false } }))
  check('Core operations leave fixture unchanged', JSON.stringify(fixture) === before)
  return { passed, failed }
}
