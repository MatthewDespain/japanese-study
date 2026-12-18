import { setCardFlag, setCardSuspension, updateStudyCard, validateCardMetadata } from '../../../../shared/study/metadata/cardMetadata'
import { DEFAULT_SM2_CONFIG, getScheduler } from '../../../../shared/study/scheduling'
import type { VocabularyCard, VocabularyData } from '../../types/vocab'
import { schedulingMetadata, vocabularySchedulingState } from './vocabularyReview'

export type VocabularyCardAction =
  | { type: 'flag'; value: boolean }
  | { type: 'suspend'; value: boolean }
  | { type: 'reset'; now: number }

/** Preserve lifetime history, counts, identity, flags, and suspension on reset.
 * Reset only the current learning cycle; daily allowances are not refunded. */
export function applyVocabularyCardAction(data: VocabularyData, cardId: string, action: VocabularyCardAction): VocabularyData {
  return updateStudyCard<VocabularyCard, VocabularyData>(data, cardId, card => {
    if (!data.words.some(word => word.id === card.wordId)) throw new Error('Vocabulary entry is missing')
    validateCardMetadata(card)
    switch (action.type) {
      case 'flag': return setCardFlag(card, action.value)
      case 'suspend': return setCardSuspension(card, action.value)
      case 'reset': {
        vocabularySchedulingState(card)
        if (action.now < (card.lastReviewedAt ?? 0) || action.now < (card.lastResetAt ?? 0)) throw new Error('Reset timestamp precedes card history')
        const state = getScheduler('sm2').initialize(action.now, DEFAULT_SM2_CONFIG)
        return { ...card, dueAt: state.dueAt, interval: state.intervalMinutes, easeFactor: state.easeFactor,
          scheduling: schedulingMetadata(state), repetitions: 0, consecutiveCorrect: 0, lastResetAt: action.now }
      }
      default: throw new Error('Invalid flashcard action')
    }
  })
}
