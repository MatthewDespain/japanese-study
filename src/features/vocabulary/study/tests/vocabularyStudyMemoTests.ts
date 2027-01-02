import { createVocabularyStudyMemo } from '../adapters/vocabularyStudyMemo'
import { memoizeStudyCalculation } from '../../../../shared/study/engine/memoizedCalculation'
import { getVocabularyStudyPool } from '../adapters/vocabularyStudyPool'
import { getVocabularyReviewPool, getVocabularyReviewForecast } from '../adapters/vocabularyReviewPool'
import { getVocabularyReviewCounts } from '../adapters/vocabularyReviewCounts'
import { buildVocabularyFolderDisplay } from '../../folders/utils/vocabularyFolderDisplay'
import { defaults, directions } from '../adapters/vocabularyStudyPreferences'
import { createVocabularyFixture } from '../../benchmarks/vocabularyFixture'
import { forecastReviews, WAIT_WINDOW_MS } from '../../../../shared/study/engine/reviewCompletion'
import { localReviewDay } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import { applyVocabularyReview, previewVocabularyReview, undoVocabularyReview } from '../review/vocabularyReview'

export function runVocabularyStudyMemoTests() {
  let passed = 0, failed = 0
  function check(label: string, ok: boolean) { if (ok) passed++; else { failed++; console.error('FAIL: ' + label) } }
  const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const { data, nodes, folderData, now } = createVocabularyFixture({ size: 100, seed: 42, history: 5 })
  const original = JSON.stringify({ data, nodes, folderData })
  const scope = { nodes, memberships: folderData.memberships, selectedFolderIds: nodes.map(n => n.id), settings: { ...defaults, directions } }
  const input = { ...scope, data }
  const memo = createVocabularyStudyMemo()
  const practice = memo.practice(data.words, data.cards, scope)
  const rawPractice = getVocabularyStudyPool({ ...scope, words: data.words, cards: data.cards, mode: 'practice', now: 0 })
  check('Practice matches original', equal(practice.cards, rawPractice.cards))
  check('Practice reuses derived result', memo.practice(data.words, data.cards, scope) === practice)
  const order = new Map(data.words.map((word, i) => [word.id, i]))
  check('Original entry ordering preserved', equal(practice.orderedIds, [...rawPractice.cards].sort((a,b) => order.get(a.wordId)! - order.get(b.wordId)!).map(c => c.id)))
  check('Lookup and selected words accurate', practice.cards.every(c => practice.byId.get(c.id) === c && practice.selectedWordIds.has(c.wordId)))
  const narrow = { ...scope, selectedFolderIds: [] }
  check('Folder selection invalidates Practice', memo.practice(data.words, data.cards, narrow).cards.length === 0)
  const typed = { ...scope, settings: { ...scope.settings, format: 'typed' as const } }
  check('Typed direction enforced', memo.practice(data.words, data.cards, typed).cards.every(c => c.direction === 'japanese-recall'))
  check('Deleted entries invalidate Practice', memo.practice([], data.cards, scope).cards.length === 0)
  const snap = memo.eligible(data, now)
  const warmAt = Math.min(now + 1, snap.nextAt - 1)
  const pool = memo.pool(input, snap)
  check('Review pool exact equivalence', equal(pool.cards, getVocabularyReviewPool(data, { ...scope, now }).cards))
  check('Review pool unchanged tick reuses result', memo.pool(input, memo.eligible(data, warmAt)) === pool)
  check('Review lookup map exact', pool.cards.every(c => pool.byId.get(c.id) === c) && equal(pool.ids, pool.cards.map(c => c.id)))
  check('Review scope change invalidates', memo.pool({ ...input, selectedFolderIds: [] }, snap).cards.length === 0)
  const flaggedData={...data,cards:data.cards.map(c=>({...c,flagged:c.id===snap.cards[0].id}))}
  const flaggedScope={...scope,flaggedOnly:true}
  const flaggedInput={...flaggedScope,data:flaggedData}
  const flaggedSnap=memo.eligible(flaggedData,now)
  check('Flagged Practice includes only flagged card',memo.practice(flaggedData.words,flaggedData.cards,flaggedScope).cards.map(c=>c.id).join()===snap.cards[0].id)
  const englishOnlyFlag={...data,cards:data.cards.map(c=>({...c,flagged:c.wordId===snap.cards[0].wordId&&c.direction==='english-recall'}))}
  check('Flagged Flashcards and MCQ honor both single-direction choices',
    (['flashcards','mcq'] as const).every(format=> {
      const english=memo.practice(englishOnlyFlag.words,englishOnlyFlag.cards,{...flaggedScope,settings:{...scope.settings,format,directions:['english-recall']}}).cards
      const japanese=memo.practice(englishOnlyFlag.words,englishOnlyFlag.cards,{...flaggedScope,settings:{...scope.settings,format,directions:['japanese-recall']}}).cards
      return english.length===1&&english.every(c=>c.flagged&&c.direction==='english-recall')&&japanese.length===0
    }))
  check('Flagged English recall never appears in Japanese-only typed practice',memo.practice(englishOnlyFlag.words,englishOnlyFlag.cards,{...typed,flaggedOnly:true}).cards.length===0)
  const bothFlagged={...data,cards:data.cards.map(c=>({...c,flagged:c.wordId===snap.cards[0].wordId}))}
  check('Flagging both recalls adds two cards only for Mixed; single recall retains one',memo.practice(bothFlagged.words,bothFlagged.cards,{...flaggedScope,settings:{...scope.settings,directions:['english-recall','japanese-recall']}}).cards.length===2&&memo.practice(bothFlagged.words,bothFlagged.cards,{...flaggedScope,settings:{...scope.settings,directions:['japanese-recall']}}).cards.length===1)
  check('Unflagging second recall removes its card',memo.practice(flaggedData.words,flaggedData.cards,flaggedScope).cards.length===1)
  check('Flagged Review forecast excludes unflagged sibling direction',getVocabularyReviewForecast(flaggedData,{...flaggedScope,now}).total===1)
  check('Flagged Review filters eligible cards and memoizes separately',memo.pool(flaggedInput,flaggedSnap).ids.join()===snap.cards[0].id)
  check('Flagged Review folder counts follow eligible flagged cards',equal([...memo.counts(flaggedData.words,nodes,scope.memberships,flaggedSnap.cards,true)],[...memo.counts(flaggedData.words,nodes,scope.memberships,flaggedSnap.cards.filter(c=>c.flagged))]))
  check('Flagged Review respects empty folder selection',memo.pool({...flaggedInput,selectedFolderIds:[]},flaggedSnap).ids.length===0)
  const counts = memo.counts(data.words, nodes, scope.memberships, snap.cards)
  check('Folder counts equivalent', equal([...counts], [...getVocabularyReviewCounts(data, nodes, scope.memberships, now)]))
  check('Folder counts reused on tick', memo.counts(data.words, nodes, scope.memberships, memo.eligible(data, warmAt).cards) === counts)
  check('Membership change invalidates counts', memo.counts(data.words, nodes, [], snap.cards) !== counts)
  const display = memo.display(data.words, nodes, scope.memberships)
  check('Folder display equivalent', equal([...display], [...buildVocabularyFolderDisplay(data.words, nodes, scope.memberships)]))
  check('Folder display reused', memo.display(data.words, nodes, scope.memberships) === display)
  check('Folder display invalidated by replacement', memo.display(data.words, [...nodes], scope.memberships) !== display)
  const active = snap.cards[0]
  const rated = applyVocabularyReview(data, previewVocabularyReview(data, active.id, now), 'again', now, 'memo-test-review')
  check('Rated card leaves pool', !memo.pool({ ...input, data: rated.data }, memo.eligible(rated.data, now)).ids.includes(active.id))
  const undone = undoVocabularyReview(rated.data, rated.undo)
  check('Undo restores pool', equal(memo.pool({ ...input, data: undone }, memo.eligible(undone, now)).ids, pool.ids))
  const due = now + WAIT_WINDOW_MS + 1000
  const future = { ...data, cards: [{ ...active, dueAt: due, suspended: false }], dailyLimits: { newCards: null, reviewCards: null } }
  const futureInput = { ...scope, data: future }
  const forecast = memo.forecast(futureInput, now)
  check('Forecast matches fresh calculation', equal(forecast, getVocabularyReviewForecast(future, { ...scope, now })))
  check('Waiting-window boundary not early', forecast.shortly === 0 && memo.forecast(futureInput, now + 999) === forecast)
  const waiting = memo.forecast(futureInput, now + 1000)
  check('Exact waiting-window boundary refresh', waiting !== forecast && waiting.shortly === 1)
  check('Countdown tick reuses scheduling forecast', memo.forecast(futureInput, now + 1001) === waiting)
  check('Due boundary refreshes', memo.forecast(futureInput, due).eligible === 1)
  check('Clock rewind refreshes', memo.forecast(futureInput, now).shortly === 0)
  check('New due card enters selected pool', memo.pool(futureInput, memo.eligible(future, due)).ids.includes(active.id))
  const midnight = new Date(now); midnight.setHours(24,0,0,0)
  const nextDay = midnight.getTime()
  const newCard = data.cards.find(c => c.scheduling?.stage === 'new')!
  const limited = { ...data, cards: [{ ...newCard, dueAt: now - 1, suspended: false }], dailyLimits: { newCards: 1, reviewCards: null }, reviewDays: { [localReviewDay(now)]: { newCards: 1, reviewCards: 0 } } }
  const limitedInput = { ...scope, data: limited }
  check('Blocked card forecast before midnight', memo.forecast(limitedInput, nextDay-1).blocked === 1)
  check('Midnight reset changes forecast', memo.forecast(limitedInput, nextDay).eligible === 1)
  check('Forecast scope invalidation', memo.forecast({ ...futureInput, selectedFolderIds: [] }, now).total === 0)
  // Independently verify forecast counts for duplicate and invalid timestamps.
  const raw = forecastReviews([{ id: 'a', dueAt: now+100, stage: 'new' }, { id: 'a', dueAt: now+200, stage: 'new' }, { id:'b', dueAt: NaN, stage:'new' }], now, { newCards:0, reviewCards:0 }, { newCards:null, reviewCards:null })
  check('Duplicate and invalid forecast records retain behavior', raw.total === 1 && raw.nextAt === now+100 && raw.shortly === 1)
  let calls = 0
  const generic = memoizeStudyCalculation((key: object, value: number) => { calls++; if (value < 0) throw new Error('test'); return { key, value } })
  const key = {}; const first = generic(key, 1)
  check('Generic same arguments skip computation', generic(key, 1) === first && calls === 1)
  try { generic(key, -1) } catch { /* expected */ }
  check('Failure preserves prior successful result', generic(key, 1) === first && calls === 2)
  check('Primitive and identity changes invalidate', generic(key, 2) !== first && generic({}, 2).key !== key && calls === 4)
  check('Fixture remains unchanged', JSON.stringify({ data, nodes, folderData }) === original)
  return { passed, failed }
}
