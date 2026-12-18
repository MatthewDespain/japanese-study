import { isCardSuspended } from '../../../../shared/study/metadata/cardMetadata'
import type { StudyAdapter } from '../../../../shared/study/types/study'
import type { VocabularyWord, VocabularyCard, CardDirection } from '../../types/vocab'

export const vocabularyStudyAdapter: StudyAdapter<VocabularyWord, VocabularyCard, CardDirection> = {
  getEntryId: word => word.id,
  getCardId: card => card.id,
  getCardEntryId: card => card.wordId,
  getDirection: card => card.direction,
  getDueAt: card => card.dueAt,
  isSuspended: isCardSuspended
}

