import type { VocabularyCard } from '../../types/vocab'
import { projectProgressCards } from '../../../../shared/study/metadata/studyProgress'
export { formatProgressInterval, formatStudyDateAdded } from '../../../../shared/study/metadata/studyProgress'

export function getVocabularyProgressCards(wordId: string, cards: readonly VocabularyCard[]) {
  return projectProgressCards(wordId,cards,card=>card.wordId,card=>card.interval)
}
