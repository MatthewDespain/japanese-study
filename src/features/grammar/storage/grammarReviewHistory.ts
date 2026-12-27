import { RepositoryError } from '../../../shared/storage/repository/contracts'
import type { ReviewHistoryRecord } from '../../../shared/storage/repository/contracts'
import { encodeReviewHistory } from '../../../shared/storage/repository/indexeddb/reviewCodec'
import type { GrammarCardRecord } from './grammarRecords'

export const grammarReviewEventId = (cardId: string, sequence: number) => JSON.stringify([cardId, sequence])
const corrupt = (): never => { throw new RepositoryError('corrupt', 'Grammar review history does not match its card or sequence.') }

export function validateGrammarEvent(event: ReviewHistoryRecord, cardId: string, sequence: number) {
  encodeReviewHistory(event)
  if (event.id !== grammarReviewEventId(cardId, sequence) || event.cardId !== cardId ||
      event.sequence !== sequence || event.mode !== 'scheduled' || event.schedulerId !== 'sm2' ||
      event.schedulerVersion !== 1 || !event.stageBefore || !event.stageAfter ||
      !Number.isSafeInteger(event.intervalBefore) || !Number.isSafeInteger(event.intervalAfter) ||
      event.intervalAfter <= 0 || event.stageAfter === 'new') corrupt()
}
export function validateGrammarHistoryTail(card: GrammarCardRecord, event: ReviewHistoryRecord | undefined) {
  const count = card.scheduling.reviewCount
  if (!count) {
    if (event || card.scheduling.stage !== 'new') corrupt()
    return
  }
  if (!event) return corrupt()
  validateGrammarEvent(event, card.id, count - 1)
  if (event.stageAfter !== card.scheduling.stage || event.intervalAfter !== card.scheduling.intervalMinutes ||
      event.timestamp + event.intervalAfter * 60000 !== card.dueAt) corrupt()
}

/** Full integrity verification belongs to backup/restore, not each rating. */
export function validateGrammarReviewHistory(cards: readonly GrammarCardRecord[], history: readonly ReviewHistoryRecord[]) {
  const byCard = new Map(cards.map(card => [card.id, [] as ReviewHistoryRecord[]]))
  for (const event of history) {
    const list = byCard.get(event.cardId)
    if (!list) return corrupt()
    list.push(event)
  }
  for (const card of cards) {
    const list = byCard.get(card.id)!.sort((a,b) => a.sequence - b.sequence)
    if (list.length !== card.scheduling.reviewCount) corrupt()
    list.forEach((event, i) => {
      validateGrammarEvent(event, card.id, i)
      const previous = list[i - 1]
      if (event.stageBefore !== (previous?.stageAfter ?? 'new') ||
          event.intervalBefore !== (previous?.intervalAfter ?? 0) ||
          (previous && event.timestamp < previous.timestamp + previous.intervalAfter * 60000)) corrupt()
    })
    validateGrammarHistoryTail(card, list.at(-1))
  }
}
