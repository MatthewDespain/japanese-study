import { forecastReviews, formatNextReviewTime, formatReviewCountdown, reviewEmptyState, summarizeReview } from '../engine/reviewCompletion'
import type { ForecastCard } from '../engine/reviewCompletion'
import { undoReviewEncounter } from '../engine/reviewProgress'
import type { ReviewEncounter } from '../engine/reviewProgress'

export function runReviewCompletionTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) { if (condition) passed++; else { failed++; console.error(label) } }
  const now = new Date(2026, 11, 14, 12).getTime()
  const unlimited = { newCards: null, reviewCards: null }
  const usage = { newCards: 1, reviewCards: 1 }
  const f = (cards: ForecastCard[]) => forecastReviews(cards, now, usage, unlimited)
  const history: ReviewEncounter[] = [{ cardId: 'a1', entryId: 'a', rating: 'again' }, { cardId: 'a2', entryId: 'a', rating: 'hard' }, { cardId: 'a1', entryId: 'a', rating: 'good' }, { cardId: 'b1', entryId: 'b', rating: 'easy' }]
  const stats = summarizeReview(history)
  check('Distinct terms, cards and encounters', stats.terms === 2 && stats.cards === 3 && stats.encounters === 4)
  check('Rating distribution', Object.values(stats.ratings).every(n => n === 1))
  check('Undo updates all statistics', summarizeReview(undoReviewEncounter(history)).terms === 1 && summarizeReview(undoReviewEncounter(history)).ratings.easy === 0)
  check('Empty statistics', summarizeReview([]).encounters === 0)
  const future: ForecastCard = { id: 'a', dueAt: now+60_000, stage: 'learning' }
  const due: ForecastCard = { id: 'b', dueAt: now, stage: 'new' }
  check('Forecast includes future cards only once', f([future,future,due]).upcoming === 1 && f([future,future,due]).total === 2)
  check('Earliest eligible future time', f([future,{...future,id:'c',dueAt:now+1000}]).nextAt === now+1000)
  check('Exact due timestamp is eligible', f([due]).eligible === 1 && f([due]).nextAt === null)
  check('Ten minute inclusive window', f([{...future,dueAt:now+600_000}]).shortly === 1 && f([{...future,dueAt:now+600_001}]).shortly === 0)
  check('Waiting state', reviewEmptyState(f([future]),1,true,false) === 'waiting')
  const tomorrow = f([{...future,dueAt:now+86_400_000}])
  check('Completed vs caught up', reviewEmptyState(tomorrow,1,true,false) === 'complete' && reviewEmptyState(tomorrow,0,true,false) === 'caught-up')
  check('Empty vs selection vs error', reviewEmptyState(f([]),0,true,false) === 'empty' && reviewEmptyState(f([]),0,false,false) === 'selection' && reviewEmptyState(f([]),0,false,true) === 'error')
  const limited = forecastReviews([due],now,usage,{newCards:1,reviewCards:null})
  check('Exhausted limit blocks due card', limited.blocked === 1 && limited.eligible === 0 && reviewEmptyState(limited,1,true,false) === 'limited')
  check('Positive exhausted limit estimates midnight', limited.nextAt === new Date(2026,11,15).getTime())
  check('Zero allowance cannot promise next day', forecastReviews([due],now,usage,{newCards:0,reviewCards:null}).nextAt === null)
  check('Learning exempt from limits', forecastReviews([future],now,usage,{newCards:0,reviewCards:0}).nextAt === future.dueAt)
  check('Future blocked today delayed to midnight', forecastReviews([{...future,stage:'review'}],now,usage,{newCards:null,reviewCards:1}).nextAt === limited.resetAt)
  check('Countdown rounds up and clamps', formatReviewCountdown(60_001) === '1:01' && formatReviewCountdown(-1) === '0:00')
  const format = (date: Date) => date.toLocaleString('en-US', { year: '2-digit', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  check('Exact minute remains unchanged', formatNextReviewTime(now, 'en-US') === format(new Date(now)))
  check('Partial minute rounds up', formatNextReviewTime(now + 1, 'en-US') === format(new Date(now + 60_000)))
  check('Rounding carries into the next day and year', formatNextReviewTime(new Date(2026, 11, 31, 23, 59, 59).getTime(), 'en-US') === format(new Date(2027, 0, 1)))
  check('Review date uses two-digit year and omits seconds', formatNextReviewTime(new Date(2026, 11, 14, 15, 27, 30).getTime(), 'en-US') === '12/14/26, 3:28 PM')
  check('Forecast read only', future.dueAt === now+60_000 && due.stage === 'new')
  return { passed, failed }
}
