import FuriganaText from '../../../../shared/japanese/FuriganaText'
import PartOfSpeechTags from '../../library/components/PartOfSpeechTags'
import type { VocabularyWord, CardDirection } from '../../types/vocab'

interface Props {
  word: VocabularyWord
  direction: CardDirection
  answer?: boolean
  showReading: boolean
  location: string
}

export default function VocabularyStudyFace({ word, direction, answer = false, showReading, location }: Props) {
  const english = direction === 'english-recall'
  const japanese = answer ? !english : english
  return <>
    <span className="study-card-location">{location}</span>
    <span className={japanese ? 'study-japanese' : 'study-answer-main'}>{japanese ? <FuriganaText japanese={word.japanese} furigana={word.furigana} showFurigana={answer || showReading} /> : word.meaning}</span>
    <span className="study-card-details">
      {answer && <span className={english ? 'study-answer-japanese' : 'study-answer-secondary'}>{english ? <FuriganaText japanese={word.japanese} furigana={word.furigana} /> : word.meaning}</span>}
      <PartOfSpeechTags value={word.partOfSpeech} />
    </span>
  </>
}
