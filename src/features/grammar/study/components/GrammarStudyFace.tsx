import InlineFuriganaText from '../../../../shared/japanese/InlineFuriganaText'
import type { GrammarEntry } from '../../types/grammar'
import type { GrammarRecallDirection } from '../../storage/grammarRecords'

interface Props {
  entry: GrammarEntry
  direction: GrammarRecallDirection
  answer?: boolean
  showReading: boolean
  location: string
}

/** The same three-track face and typography as VocabularyStudyFace, with
 * inline annotations and a JLPT badge instead of part-of-speech tags. */
export default function GrammarStudyFace({ entry, direction, answer = false, showReading, location }: Props) {
  const english = direction === 'english-recall'
  const japanese = answer ? !english : english
  return <>
    <span className="study-card-location">{location}</span>
    <span className={japanese ? 'study-japanese' : 'study-answer-main grammar-study-meaning'}>
      <InlineFuriganaText text={japanese ? entry.grammar : entry.meaning} lang={japanese ? 'ja' : 'en'} showFurigana={answer || showReading} />
    </span>
    <span className="study-card-details">
      {answer && <span className={english ? 'study-answer-japanese' : 'study-answer-secondary grammar-study-meaning'}>
        <InlineFuriganaText text={english ? entry.grammar : entry.meaning} lang={english ? 'ja' : 'en'} />
      </span>}
      {entry.jlpt && <span className={'grammar-jlpt ' + entry.jlpt.toLowerCase()}>{entry.jlpt}</span>}
    </span>
  </>
}
