import { isCardFlagged, isCardSuspended, validateCardMetadata } from '../../../../shared/study/metadata/cardMetadata'
import { DEFAULT_SM2_CONFIG } from '../../../../shared/study/scheduling'
import { createCard, getDueCards } from '../../flashcards/spacedRepetition'
import { applyVocabularyCardAction } from '../review/vocabularyCardMetadata'
import { applyVocabularyReview, dailyReviewUsage, eligibleVocabularyReviews, previewVocabularyReview, undoVocabularyReview, vocabularySchedulingState } from '../review/vocabularyReview'
import { getVocabularyReviewForecast, getVocabularyReviewPool, normalizeVocabularyReviewPreferences } from '../adapters/vocabularyReviewPool'
import { getVocabularyStudyPool } from '../adapters/vocabularyStudyPool'
import { buildVocabularyFolderNodes } from '../../folders/utils/vocabularyFolderMembership'
import { loadVocabulary, saveVocabulary, commitVocabularyRevision, vocabularyStorageRevision } from '../../storage/vocabStorage'
import type { VocabularyData, VocabularyWord } from '../../types/vocab'

export function runVocabularyCardMetadataTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) { if (condition) passed++; else { failed++; console.error(label) } }
  function rejects(fn: () => unknown) { try { fn(); return false } catch { return true } }
  const now = new Date(2026, 11, 14, 12).getTime()
  const word: VocabularyWord = { id: 'w', japanese: '地理', furigana: '[ち][り]', meaning: 'Geography', partOfSpeech: 'Noun', course: '', lesson: '', createdAt: now, updatedAt: now }
  const a = { ...createCard(word.id, 'japanese-recall'), dueAt: now }
  const b = { ...createCard(word.id, 'english-recall'), dueAt: now }
  const base: VocabularyData = { version: 3, words: [word], cards: [a,b] }
  const original = JSON.stringify(base)
  const nodes = buildVocabularyFolderNodes([])
  const selection = { nodes, memberships: [], selectedFolderIds: nodes.map(n => n.id), settings: normalizeVocabularyReviewPreferences(null), now }
  check('Legacy defaults are active and unflagged', !isCardFlagged(a) && !isCardSuspended(a))
  const flagged = applyVocabularyCardAction(base, a.id, { type: 'flag', value: true })
  check('Flag stored independently', isCardFlagged(flagged.cards[0]) && flagged.cards[1] === b)
  check('Flag preserves scheduling and history', flagged.cards[0].scheduling === a.scheduling && flagged.cards[0].history === a.history && flagged.cards[0].dueAt === a.dueAt)
  check('Flag does not change review eligibility', eligibleVocabularyReviews(flagged, now).length === 2)
  check('Repeated flag is a no-op', applyVocabularyCardAction(flagged, a.id, { type: 'flag', value: true }) === flagged)
  check('Unflag works', !isCardFlagged(applyVocabularyCardAction(flagged, a.id, { type: 'flag', value: false }).cards[0]))
  const suspended = applyVocabularyCardAction(flagged, a.id, { type: 'suspend', value: true })
  check('Suspension independent of flag', isCardSuspended(suspended.cards[0]) && isCardFlagged(suspended.cards[0]))
  check('Suspension preserves original interval and due date', suspended.cards[0].dueAt === a.dueAt && suspended.cards[0].interval === a.interval)
  check('Due helper excludes suspension', getDueCards(suspended.cards, now).map(c => c.id).join() === b.id)
  check('Review eligibility excludes suspension', eligibleVocabularyReviews(suspended, now).map(c => c.id).join() === b.id)
  check('Review pool excludes suspension', getVocabularyReviewPool(suspended, selection).cards.map(c => c.id).join() === b.id)
  check('Forecast excludes suspended due card', getVocabularyReviewForecast(suspended, selection).total === 1)
  check('Forecast excludes suspended future card', getVocabularyReviewForecast({ ...suspended, cards: [{ ...suspended.cards[0], dueAt: now + 1000 }, b] }, selection).upcoming === 0)
  check('Practice includes suspended card', getVocabularyStudyPool({ ...selection, words: base.words, cards: suspended.cards, mode: 'practice' }).cards.length === 2)
  check('Direct review-mode study pool excludes suspension', getVocabularyStudyPool({ ...selection, words: base.words, cards: suspended.cards, mode: 'review' }).cards.length === 1)
  check('Suspended card cannot be previewed', rejects(() => previewVocabularyReview(suspended, a.id, now)))
  const preview = previewVocabularyReview(base, a.id, now)
  check('Stale preview cannot rate a suspended card', rejects(() => applyVocabularyReview(suspended, preview, 'good', now, 'blocked')))
  const resumed = applyVocabularyCardAction(suspended, a.id, { type: 'suspend', value: false })
  check('Resume preserves schedule and flag', eligibleVocabularyReviews(resumed, now).length === 2 && resumed.cards[0].dueAt === a.dueAt && isCardFlagged(resumed.cards[0]))
  check('Resume does not learn ahead', eligibleVocabularyReviews({ ...resumed, cards: [{ ...resumed.cards[0], dueAt: now+1 }, b] }, now).length === 1)
  const rated = applyVocabularyReview(flagged, previewVocabularyReview(flagged, a.id, now), 'good', now, 'r1')
  check('Rating preserves flag', isCardFlagged(rated.data.cards[0]))
  const old = rated.data.cards[0]
  const reset = applyVocabularyCardAction(rated.data, a.id, { type: 'reset', now: now+1 })
  const fresh = reset.cards[0], state = vocabularySchedulingState(fresh)
  check('Reset makes new due card', state.stage === 'new' && state.dueAt === now+1 && state.intervalMinutes === 0)
  check('Reset clears scheduler progress', state.easeFactor === DEFAULT_SM2_CONFIG.initialEase && state.reviewCount === 0 && state.lapses === 0 && !state.isLeech && state.learningStep === null && state.recoveryDays === null)
  check('Reset clears current streak', fresh.repetitions === 0 && fresh.consecutiveCorrect === 0)
  check('Reset preserves lifetime history and counters', fresh.history === old.history && fresh.totalReviews === old.totalReviews && fresh.correctReviews === old.correctReviews && fresh.incorrectReviews === old.incorrectReviews && fresh.lastRating === old.lastRating && fresh.lastReviewedAt === old.lastReviewedAt)
  check('Reset preserves identity and flags', fresh.id === a.id && fresh.wordId === a.wordId && fresh.direction === a.direction && isCardFlagged(fresh) && fresh.lastResetAt === now+1 && reset.cards[1] === b)
  check('Reset preserves daily usage', reset.reviewDays === rated.data.reviewDays && dailyReviewUsage(reset, now+1).newCards === 1)
  check('Reset does not bypass daily limit', !eligibleVocabularyReviews({ ...reset, dailyLimits: { newCards: 1, reviewCards: null } }, now+1).some(c => c.id === a.id))
  const resetSuspended = applyVocabularyCardAction(applyVocabularyCardAction(rated.data, a.id, { type: 'suspend', value: true }), a.id, { type: 'reset', now: now+1 })
  check('Reset preserves suspension', isCardSuspended(resetSuspended.cards[0]) && eligibleVocabularyReviews(resetSuspended, now+1).length === 1)
  const rerated = applyVocabularyReview(reset, previewVocabularyReview(reset, a.id, now+1), 'again', now+1, 'r2')
  check('First rating after reset starts learning with appended history', rerated.data.cards[0].scheduling?.stage === 'learning' && rerated.data.cards[0].history.length === 2 && rerated.data.cards[0].totalReviews === 2 && rerated.data.cards[0].lastResetAt === now+1)
  check('Undo post-reset rating restores reset state', JSON.stringify(undoVocabularyReview(rerated.data, rerated.undo).cards[0]) === JSON.stringify(fresh))
  check('Undo pre-reset rating cannot overwrite reset', rejects(() => undoVocabularyReview(reset, rated.undo)))
  check('Undo cannot overwrite new flag state', rejects(() => undoVocabularyReview(applyVocabularyCardAction(rated.data, a.id, { type: 'flag', value: false }), rated.undo)))
  check('Other direction metadata does not invalidate undo', isCardFlagged(undoVocabularyReview(applyVocabularyCardAction(rated.data, b.id, { type: 'flag', value: true }), rated.undo).cards[1]))
  check('Unknown and duplicate IDs rejected', rejects(() => applyVocabularyCardAction(base, 'missing', { type: 'flag', value: true })) && rejects(() => applyVocabularyCardAction({ ...base, cards: [a,a] }, a.id, { type: 'flag', value: true })))
  check('Orphan card rejected', rejects(() => applyVocabularyCardAction({ ...base, words: [] }, a.id, { type: 'flag', value: true })))
  check('Invalid metadata rejected', rejects(() => validateCardMetadata({ flagged: 'yes' as unknown as boolean })) && rejects(() => validateCardMetadata({ suspended: 1 as unknown as boolean })) && rejects(() => validateCardMetadata({ lastResetAt: NaN })))
  check('Invalid or backwards reset time rejected', rejects(() => applyVocabularyCardAction(rated.data, a.id, { type: 'reset', now: now-1 })) && rejects(() => applyVocabularyCardAction(base, a.id, { type: 'reset', now: NaN })))
  check('Source snapshot unchanged', JSON.stringify(base) === original)
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const values = new Map<string, string>()
  let failWrite = false
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { if (failWrite) throw new Error('Quota exceeded'); values.set(key, value) } } })
  try {
    saveVocabulary(base)
    const revision = vocabularyStorageRevision()
    check('Legacy load unchanged', JSON.stringify(loadVocabulary()) === original && vocabularyStorageRevision() === revision)
    failWrite = true
    check('Failed metadata save preserves original bytes', rejects(() => commitVocabularyRevision(resetSuspended, revision)) && vocabularyStorageRevision() === revision)
    failWrite = false
    const committed = commitVocabularyRevision(resetSuspended, revision)
    check('Metadata and reset history survive reload', JSON.stringify(loadVocabulary()) === JSON.stringify(resetSuspended))
    check('Stale storage revision rejected', rejects(() => commitVocabularyRevision(base, revision)) && vocabularyStorageRevision() === committed)
    saveVocabulary({ ...base, cards: [{ ...a, suspended: 'false' as unknown as boolean }, b] })
    const invalid = vocabularyStorageRevision()
    check('Malformed metadata blocks load without overwriting storage', rejects(() => loadVocabulary()) && vocabularyStorageRevision() === invalid)
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
  return { passed, failed }
}
