import StudyProgressDialog from '../../../../shared/study/components/StudyProgressDialog'
import type { CardManagementActions } from '../../../../shared/study/components/StudyProgressDialog'
import FuriganaText from '../../../../shared/japanese/FuriganaText'
import { getVocabularyProgressCards, formatStudyDateAdded } from '../utils/vocabularyStudyProgress'
import type { VocabularyWord, VocabularyCard } from '../../types/vocab'

export default function VocabularyStudyProgress({ word, cards, onClose, ...actions }: CardManagementActions & { word: VocabularyWord; cards: VocabularyCard[]; onClose: () => void }) {
  return <StudyProgressDialog {...actions} onClose={onClose} dateAdded={formatStudyDateAdded(word.createdAt)} cards={getVocabularyProgressCards(word.id, cards)} entry={<><strong lang="ja"><FuriganaText japanese={word.japanese} furigana={word.furigana} showFurigana /></strong><span>{word.meaning}</span></>} />
}
