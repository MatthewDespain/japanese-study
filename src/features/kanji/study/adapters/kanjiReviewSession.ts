import type { KanjiRevision } from '../../storage/kanjiRepository'
import type { KanjiUndoToken } from '../../storage/kanjiReviewRepository'
import type { KanjiCardRecord } from '../../storage/kanjiRecords'
import type { ReviewRating } from '../../../../shared/study/scheduling'
import { previewKanjiReview } from '../review/kanjiReview'
import type { KanjiReviewDay, KanjiReviewPreview } from '../review/kanjiReview'

export function canUndoKanjiRating(token: KanjiUndoToken|null,snapshot: KanjiRevision) {
  return token!==null&&token.kanjiRevision===snapshot.kanjiRevision&&token.folderRevision===snapshot.folderRevision
}

/** Verify the shown rating against the actual submission time, not a stale
 * countdown render. The repository repeats these checks before any write. */
export function kanjiRatingPreviewMatches(card:KanjiCardRecord, context:KanjiReviewDay, shown:KanjiReviewPreview,rating:ReviewRating,at:number) {
  if(shown.day!==context.day||shown.cardId!==card.id||at<shown.at)return false
  const fresh=previewKanjiReview(card,context,at)
  return fresh.revision===shown.revision&&fresh.ratings[rating].state.intervalMinutes===shown.ratings[rating].state.intervalMinutes
}
