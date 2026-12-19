import { getReviewProgress, recordReviewActivity, undoReviewActivity, formatReviewInterval, recordReviewEncounter, restoreReviewCard, undoReviewEncounter } from '../engine/reviewProgress'
import { reconcileReviewQueue } from '../engine/reviewQueue'
import { createStudySession } from '../engine/session'

export function runReviewProgressTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) { if (condition) passed++; else { failed++; console.error(label) } }
  const initial = createStudySession(['a','b','c'])
  const first = recordReviewEncounter([], { cardId: 'a', rating: 'again' })
  const next = reconcileReviewQueue(initial, ['b','c'], () => 0)
  check('Rated card leaves queue', next.queue.join() === 'b,c')
  check('Next card advances hidden', next.currentId === 'b' && !next.revealed)
  const due = reconcileReviewQueue(next, ['b','c','a'], () => 0)
  check('Newly due card returns at end', due.queue.join() === 'b,c,a' && due.currentId === 'b')
  const repeated = recordReviewEncounter(first, { cardId: 'a', rating: 'good' })
  check('Repeated due encounters count separately', repeated.length === 2 && first.length === 1)
  const restored = restoreReviewCard(next, 'a')
  check('Undo restores active card revealed', restored.currentId === 'a' && restored.revealed)
  check('Undo restores queue without duplicates', restored.queue.join() === 'a,b,c' && restoreReviewCard(due,'a').queue.join() === 'a,b,c')
  check('Undo removes latest encounter only', undoReviewEncounter(repeated).length === 1 && undoReviewEncounter(repeated)[0].rating === 'again')
  check('Undo empty history safe', undoReviewEncounter([]).length === 0)
  check('Minute interval label', formatReviewInterval(1) === '1m' && formatReviewInterval(15) === '15m')
  check('Hour interval label', formatReviewInterval(90) === '1.5h')
  check('Day interval label', formatReviewInterval(1440) === '1d' && formatReviewInterval(730*1440) === '730d')
  check('Empty queue can receive new due card', reconcileReviewQueue(createStudySession([]), ['a'], () => 0).currentId === 'a')
  check('Initial progress has zero completed', getReviewProgress([], initial.queue).reviewed === 0 && getReviewProgress([], initial.queue).total === 3)
  check('Rating advances progress', getReviewProgress(first, next.queue).reviewed === 1 && getReviewProgress(first, next.queue).total === 3)
  check('Returning card extends total', getReviewProgress(first, due.queue).total === 4)
  check('Empty queue after rating is complete', getReviewProgress(repeated, []).total === 2)
  check('Undo restores denominator', getReviewProgress([], restored.queue).total === 3)
  const activity = { history: [], lastRating: null }
  const ratedA = recordReviewActivity(activity, { cardId: 'a', rating: 'again' })
  const ratedB = recordReviewActivity(ratedA, { cardId: 'b', rating: 'easy' })
  const undoneB = undoReviewActivity(ratedB)
  check('Last displayed rating follows successful submissions', ratedA.lastRating === 'again' && ratedB.lastRating === 'easy')
  check('Undo preserves latest rating rather than showing previous card', undoneB.lastRating === 'easy' && undoneB.history.length === 1 && undoneB.history[0].cardId === 'a')
  const undoneFirst = undoReviewActivity(ratedA)
  check('Undo first encounter preserves rating with empty history', undoneFirst.lastRating === 'again' && undoneFirst.history.length === 0)
  const rerated = recordReviewActivity(undoneB, { cardId: 'b', rating: 'hard' })
  check('Rerating restored card replaces display and records new encounter', rerated.lastRating === 'hard' && rerated.history.length === 2 && rerated.history[1].rating === 'hard')
  check('Display does not inflate completed review count', getReviewProgress(undoneB.history, ['b','c']).reviewed === 1 && getReviewProgress(undoneFirst.history, ['a','b','c']).reviewed === 0)
  check('Activity operations leave earlier snapshots intact', ratedB.history.length === 2 && ratedB.lastRating === 'easy' && activity.history.length === 0 && activity.lastRating === null)
  return { passed, failed }
}
