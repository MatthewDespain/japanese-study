import { createVocabularyEligibilityReader } from '../review/vocabularyEligibilitySnapshot'
import { eligibleVocabularyReviews, previewVocabularyReview, previewEligibleVocabularyReview, applyVocabularyReview, undoVocabularyReview } from '../review/vocabularyReview'
import { applyVocabularyCardAction } from '../review/vocabularyCardMetadata'
import { createVocabularyFixture } from '../../benchmarks/vocabularyFixture'
import { createTimeBoundaryCache } from '../../../../shared/study/engine/timeBoundaryCache'
import { localReviewDay } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import { getVocabularyReviewCounts } from '../adapters/vocabularyReviewCounts'
import { getVocabularyReviewPool } from '../adapters/vocabularyReviewPool'
import { defaults, directions } from '../adapters/vocabularyStudyPreferences'

export function runVocabularyEligibilitySnapshotTests() {
  let passed = 0, failed = 0
  function check(name: string, ok: boolean) { if (ok) passed++; else { failed++; console.error(name) } }
  function rejects(fn: () => unknown) { try { fn(); return false } catch { return true } }
  const { data: fixture, nodes, folderData, now } = createVocabularyFixture({ size: 100, seed: 42, history: 5 })
  const reader = createVocabularyEligibilityReader()
  const ids = (cards: readonly { id: string }[]) => JSON.stringify(cards.map(c => c.id))
  const original = JSON.stringify(fixture)
  const first = reader(fixture, now)
  check('Initial exact equivalence', ids(first.cards) === ids(eligibleVocabularyReviews(fixture, now)))
  check('Unique count', first.count === new Set(first.cards.map(c => c.id)).size)
  check('Read-only snapshot', Object.isFrozen(first) && Object.isFrozen(first.cards))
  check('Same timestamp reuses snapshot', reader(fixture, now) === first)
  check('Before next boundary reuses snapshot', reader(fixture, Math.min(now + 1, first.nextAt - 1)) === first)
  check('Exact boundary refreshes', reader(fixture, first.nextAt) !== first)
  check('Exact boundary equals scan', ids(reader(fixture, first.nextAt).cards) === ids(eligibleVocabularyReviews(fixture, first.nextAt)))
  check('Backward clock equals scan', ids(reader(fixture, now - 1).cards) === ids(eligibleVocabularyReviews(fixture, now - 1)))
  const midnight = new Date(now); midnight.setHours(24, 0, 0, 0)
  check('Midnight matches scan', ids(reader(fixture, midnight.getTime()).cards) === ids(eligibleVocabularyReviews(fixture, midnight.getTime())))
  const newCard = first.cards.find(c => c.scheduling?.stage === 'new')!
  const quota = { ...fixture, cards: [newCard], dailyLimits: { newCards: 1, reviewCards: null }, reviewDays: { [localReviewDay(now)]: { newCards: 1, reviewCards: 0 } } }
  check('Exhausted allowance stays blocked before midnight', reader(quota, midnight.getTime() - 1).count === 0)
  check('Midnight restores allowance without a due-time crossing', reader(quota, midnight.getTime()).count === 1)
  const future = { ...fixture, cards: [{ ...newCard, dueAt: now + 1000 }] }
  check('Never eligible before exact millisecond', reader(future, now + 999).count === 0)
  check('Exactly due becomes eligible', reader(future, now + 1000).count === 1)
  check('Clock rewind removes previously due card', reader(future, now + 999).count === 0)
  const active = first.cards[0]
  const preview = previewVocabularyReview(fixture, active.id, now)
  check('Display preview equals fresh preview', JSON.stringify(previewEligibleVocabularyReview(fixture, active.id, now, first.cards)) === JSON.stringify(preview))
  const rated = applyVocabularyReview(fixture, preview, 'again', now, 'snapshot-test-review')
  check('Rating invalidates snapshot', !reader(rated.data, now).cards.some(c => c.id === active.id))
  const undone = undoVocabularyReview(rated.data, rated.undo)
  check('Undo restores eligible card', ids(reader(undone, now).cards) === ids(eligibleVocabularyReviews(undone, now)))
  const suspended = applyVocabularyCardAction(fixture, active.id, { type: 'suspend', value: true })
  check('Suspension invalidates', !reader(suspended, now).cards.some(c => c.id === active.id))
  const flagged = applyVocabularyCardAction(fixture, active.id, { type: 'flag', value: !active.flagged })
  check('Flag refreshes card reference', reader(flagged, now).cards.find(c => c.id === active.id)?.flagged === !active.flagged)
  const reset = applyVocabularyCardAction(fixture, active.id, { type: 'reset', now })
  check('Reset matches scan', ids(reader(reset, now).cards) === ids(eligibleVocabularyReviews(reset, now)))
  const limited = { ...fixture, dailyLimits: { newCards: 0, reviewCards: 0 } }
  check('Limit change matches scan', ids(reader(limited, now).cards) === ids(eligibleVocabularyReviews(limited, now)))
  check('Deleted word excluded', !reader({ ...fixture, words: fixture.words.filter(w => w.id !== active.wordId) }, now).cards.some(c => c.wordId === active.wordId))
  check('Invalid limits fail', rejects(() => reader({ ...fixture, dailyLimits: { newCards: -1, reviewCards: null } }, now)))
  check('Invalid time fails', rejects(() => reader(fixture, NaN)))
  const read = (data: typeof fixture, at: number) => reader(data, at).cards
  const selection = { nodes, memberships: folderData.memberships, selectedFolderIds: nodes.map(n => n.id), settings: { ...defaults, directions }, now }
  check('Pool equivalent', ids(getVocabularyReviewPool(fixture, selection, read).cards) === ids(getVocabularyReviewPool(fixture, selection).cards))
  check('Folder counts equivalent', JSON.stringify([...getVocabularyReviewCounts(fixture, nodes, folderData.memberships, now, read)]) === JSON.stringify([...getVocabularyReviewCounts(fixture, nodes, folderData.memberships, now)]))
  check('Source unchanged', JSON.stringify(fixture) === original)
  let calls = 0, context = 'a'
  const generic = createTimeBoundaryCache((input: { id: number }, at) => { calls++; return { value: { id: input.id, at }, nextAt: at + 10 } }, () => context)
  const input = { id: 1 }
  const start = generic(input, 0)
  check('Generic unchanged clock skips compute', generic(input, 9) === start && calls === 1)
  check('Generic boundary is exclusive', generic(input, 10) !== start && calls === 2)
  context = 'b'
  check('Context invalidates before boundary', generic(input, 11).at === 11 && calls === 3)
  check('Backward clock invalidates', generic(input, 5).at === 5 && calls === 4)
  check('Different input invalidates', generic({ id: 1 }, 5).at === 5 && calls === 5)
  let attempts = 0
  const failure = createTimeBoundaryCache(() => { if (++attempts === 1) throw new Error('test'); return { value: 1, nextAt: Infinity } }, () => 'day')
  check('Failures not cached', rejects(() => failure(input, 0)) && failure(input, 0) === 1 && attempts === 2)
  return { passed, failed }
}
