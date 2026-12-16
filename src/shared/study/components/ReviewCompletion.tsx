import { CheckCircle, Clock, CalendarClock, FolderOpen, AlertCircle } from 'lucide-react'
import { formatNextReviewTime, formatReviewCountdown, reviewEmptyState, summarizeReview } from '../engine/reviewCompletion'
import type { ReviewForecast } from '../engine/reviewCompletion'
import type { ReviewEncounter } from '../engine/reviewProgress'
import { REVIEW_RATINGS } from '../scheduling/types'

interface Props { forecast: ReviewForecast; history: readonly ReviewEncounter[]; now: number; hasSelection: boolean; error: boolean }
export default function ReviewCompletion({ forecast, history, now, hasSelection, error }: Props) {
  const stats = summarizeReview(history)
  const state = reviewEmptyState(forecast, stats.encounters, hasSelection, error)
  const title = { error: 'Unable to load review cards', selection: 'Select folders to review', empty: 'No flashcards in this selection', waiting: 'Waiting for next review', limited: 'Daily review limit reached', complete: 'Review complete!', 'caught-up': "You're all caught up!" }[state]
  const Icon = state === 'error' ? AlertCircle : state === 'selection' || state === 'empty' ? FolderOpen : state === 'waiting' ? Clock : state === 'limited' ? CalendarClock : CheckCircle
  const showForecast = !error && hasSelection && forecast.total > 0
  return <section className="study-empty study-review-completion" aria-label="Review session results">
    <Icon size={38} className="study-completion-icon" aria-hidden="true" />
    <h3 role="status">{title}</h3>
    {stats.encounters > 0 && <><div className="study-completion-stats"><div><strong>{stats.terms}</strong><span>Terms reviewed</span></div><div><strong>{stats.cards}</strong><span>Flashcards reviewed</span></div><div><strong>{stats.encounters}</strong><span>Reviews completed</span></div></div>
      <div className="study-review-distribution">{REVIEW_RATINGS.map(rating => <div key={rating} className={`study-review-count-${rating}`}><strong>{stats.ratings[rating]}</strong><span>{rating}</span></div>)}</div></>}
    {showForecast && <div className="study-review-forecast">
      {forecast.blocked > 0 && <p>{forecast.blocked} due {forecast.blocked === 1 ? 'card is' : 'cards are'} blocked by today's limits.</p>}
      {forecast.nextAt !== null ? <>{state === 'waiting' ? <><span>Next eligible review in</span><strong className="study-review-countdown" role="timer">{formatReviewCountdown(forecast.nextAt - now)}</strong><span>{forecast.shortly} {forecast.shortly === 1 ? 'card becomes' : 'cards become'} eligible within 10 minutes. Review resumes automatically.</span></> : <><span>Next estimated eligible review</span><strong>{formatNextReviewTime(forecast.nextAt)}</strong></>}</> : <p>{forecast.blocked ? 'Increase the relevant daily limit to review these cards.' : 'No upcoming eligible reviews under the current limits.'}</p>}
      {forecast.upcoming > 0 && <span>{forecast.upcoming} {forecast.upcoming === 1 ? 'card is' : 'cards are'} scheduled for later.</span>}
    </div>}
    {state === 'selection' && <p>Choose folders in the folder explorer.</p>}
    {state === 'empty' && <p>Try another folder or answer direction.</p>}
  </section>
}
