import type { ReviewHistoryRecord } from '../../../shared/storage/repository/contracts'
import { sm2ReviewEventId, validateSm2Event, validateSm2HistoryTail, validateSm2ReviewHistory } from '../../../shared/storage/repository/sm2ReviewHistory'
import type { GrammarCardRecord } from './grammarRecords'

export const grammarReviewEventId = sm2ReviewEventId
export function validateGrammarEvent(event: ReviewHistoryRecord, cardId: string, sequence: number) {
  validateSm2Event(event,cardId,sequence,'Grammar')
}
export function validateGrammarHistoryTail(card:GrammarCardRecord,event:ReviewHistoryRecord|undefined) {
  validateSm2HistoryTail(card,event,'Grammar')
}
export function validateGrammarReviewHistory(cards:readonly GrammarCardRecord[],history:readonly ReviewHistoryRecord[]) {
  validateSm2ReviewHistory(cards,history,'Grammar')
}
