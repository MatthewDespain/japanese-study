import type { GrammarRevision } from '../../storage/grammarRepository'
import type { GrammarUndoToken } from '../../storage/grammarReviewRepository'
import type { GrammarCardRecord } from '../../storage/grammarRecords'
import type { ReviewRating } from '../../../../shared/study/scheduling'
import { previewGrammarReview } from '../review/grammarReview'
import type { GrammarReviewDay, GrammarReviewPreview } from '../review/grammarReview'

export function canUndoGrammarRating(token: GrammarUndoToken|null,snapshot: GrammarRevision) {
  return token!==null&&token.grammarRevision===snapshot.grammarRevision&&token.folderRevision===snapshot.folderRevision
}

/** Verify the shown rating against the actual submission time, not a stale
 * countdown render. The repository repeats these checks before any write. */
export function grammarRatingPreviewMatches(card:GrammarCardRecord, context:GrammarReviewDay, shown:GrammarReviewPreview,rating:ReviewRating,at:number) {
  if(shown.day!==context.day||shown.cardId!==card.id||at<shown.at)return false
  const fresh=previewGrammarReview(card,context,at)
  return fresh.revision===shown.revision&&fresh.ratings[rating].state.intervalMinutes===shown.ratings[rating].state.intervalMinutes
}
