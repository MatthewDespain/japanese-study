import { RepositoryError } from './contracts'
import type { ReviewHistoryRecord } from './contracts'
import { encodeReviewHistory } from './indexeddb/reviewCodec'
import { sm2HistoryCount } from './sm2Records'
import type { Sm2CardRecord } from './sm2Records'

export const sm2ReviewEventId = (cardId: string, sequence: number) => JSON.stringify([cardId, sequence])
const corrupt = (label:string): never => { throw new RepositoryError('corrupt', label+' review history does not match its card or sequence.') }

export function validateSm2Event(event: ReviewHistoryRecord, cardId: string, sequence: number, label:string) {
  encodeReviewHistory(event)
  if (event.id !== sm2ReviewEventId(cardId, sequence) || event.cardId !== cardId ||
      event.sequence !== sequence || event.mode !== 'scheduled' || event.schedulerId !== 'sm2' ||
      event.schedulerVersion !== 1 || !event.stageBefore || !event.stageAfter ||
      !Number.isSafeInteger(event.intervalBefore) || !Number.isSafeInteger(event.intervalAfter) ||
      event.intervalAfter <= 0 || event.stageAfter === 'new') corrupt(label)
}
export function validateSm2HistoryTail(card: Sm2CardRecord, event: ReviewHistoryRecord | undefined, label:string) {
  const count = sm2HistoryCount(card)
  if (!count) {
    if (event || card.scheduling.stage !== 'new' || (card.lastResetAt!==undefined&&card.dueAt!==card.lastResetAt)) corrupt(label)
    return
  }
  if (!event) return corrupt(label)
  validateSm2Event(event, card.id, count - 1,label)
  if (card.scheduling.reviewCount===0) {
    if(card.lastResetAt===undefined||event.timestamp>card.lastResetAt||card.scheduling.stage!=='new'||card.dueAt!==card.lastResetAt)corrupt(label)
    return
  }
  if ((card.lastResetAt!==undefined&&event.timestamp<card.lastResetAt)||event.stageAfter !== card.scheduling.stage || event.intervalAfter !== card.scheduling.intervalMinutes ||
      event.timestamp + event.intervalAfter * 60000 !== card.dueAt) corrupt(label)
}

/** Full integrity verification belongs to backup/restore, not each rating. */
export function validateSm2ReviewHistory(cards: readonly Sm2CardRecord[], history: readonly ReviewHistoryRecord[], label:string) {
  const byCard = new Map(cards.map(card => [card.id, [] as ReviewHistoryRecord[]]))
  for (const event of history) {
    const list = byCard.get(event.cardId)
    if (!list) return corrupt(label)
    list.push(event)
  }
  for (const card of cards) {
    const list = byCard.get(card.id)!.sort((a,b) => a.sequence - b.sequence)
    if (list.length !== sm2HistoryCount(card)) corrupt(label)
    list.forEach((event, i) => {
      validateSm2Event(event, card.id, i,label)
      const previous = list[i - 1]
      const offset=card.historySequenceOffset??0
      const resetBoundary=previous&&event.stageBefore==='new'&&event.intervalBefore===0
      if(resetBoundary) {
        if(card.lastResetAt===undefined||i>offset||event.timestamp<previous.timestamp)corrupt(label)
      } else if(event.stageBefore !== (previous?.stageAfter ?? 'new') ||
          event.intervalBefore !== (previous?.intervalAfter ?? 0) ||
          (previous && event.timestamp < previous.timestamp + previous.intervalAfter * 60000)) corrupt(label)
      if(card.lastResetAt!==undefined) {
        if(i<offset&&event.timestamp>card.lastResetAt)corrupt(label)
        if(i===offset&&(event.stageBefore!=='new'||event.intervalBefore!==0||event.timestamp<card.lastResetAt))corrupt(label)
      }
    })
    validateSm2HistoryTail(card, list.at(-1),label)
  }
}
