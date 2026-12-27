import { REVIEW_RATINGS } from '../scheduling/types'
import type { RatingPreviews, ReviewRating, SchedulingState } from '../scheduling/types'
import { formatReviewInterval } from '../engine/reviewProgress'

export default function ReviewRatingControls({ previews, onRate, disabled = false }: { disabled?: boolean; previews: RatingPreviews<SchedulingState>; onRate: (rating: ReviewRating, at: number) => void }) {
  return <div className="study-review-ratings" role="group" aria-label="Rate your recall">
    {REVIEW_RATINGS.map((rating, index) => <button type="button" key={rating} className={`study-review-rating study-review-rating-${rating}`} disabled={disabled} onClick={() => onRate(rating, Date.now())} aria-keyshortcuts={String(index+1)}><strong>{rating[0].toUpperCase()+rating.slice(1)}</strong><span>{formatReviewInterval(previews[rating].state.intervalMinutes)}</span></button>)}
  </div>
}
