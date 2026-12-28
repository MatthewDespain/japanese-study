import type { ReviewHistoryRecord } from '../../../shared/storage/repository/contracts'
import { sm2ReviewEventId, validateSm2Event, validateSm2HistoryTail, validateSm2ReviewHistory } from '../../../shared/storage/repository/sm2ReviewHistory'
import type { KanjiCardRecord } from './kanjiRecords'

export const kanjiReviewEventId=sm2ReviewEventId
export function validateKanjiEvent(event:ReviewHistoryRecord,cardId:string,sequence:number) {
  validateSm2Event(event,cardId,sequence,'Kanji')
}
export function validateKanjiHistoryTail(card:KanjiCardRecord,event:ReviewHistoryRecord|undefined) {
  validateSm2HistoryTail(card,event,'Kanji')
}
export function validateKanjiReviewHistory(cards:readonly KanjiCardRecord[],history:readonly ReviewHistoryRecord[]) {
  validateSm2ReviewHistory(cards,history,'Kanji')
}
