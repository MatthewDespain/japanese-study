import type { KanjiEntry } from '../../types/kanji'
import type { KanjiRecallDirection } from '../../storage/kanjiRecords'
import '../styles/kanjiStudy.css'

type ReadingEntry = Pick<KanjiEntry, 'onyomi' | 'kunyomi'>

function KanjiStudyReadingGroup({ type, readings }: { type: 'onyomi' | 'kunyomi'; readings: readonly string[] }) {
  if (!readings.length) return null
  return <span className={'kanji-study-reading-group kanji-study-' + type}>
    <span className="kanji-study-reading-label">{type === 'onyomi' ? "On'yomi" : "Kun'yomi"}</span>
    <span lang="ja" className="kanji-study-reading-text">{readings.join(' / ')}</span>
  </span>
}

/** Reading-only hints on an English prompt must not expose the target Kanji. */
export function KanjiStudyReadings({ entry }: { entry: ReadingEntry }) {
  if (!entry.onyomi.length && !entry.kunyomi.length) return null
  return <span className="kanji-study-readings">
    <KanjiStudyReadingGroup type="onyomi" readings={entry.onyomi}/>
    <KanjiStudyReadingGroup type="kunyomi" readings={entry.kunyomi}/>
  </span>
}

/** Equal side tracks keep the Kanji centered even when readings are hidden,
 * absent or of unequal length. Use spans so the shared flip button remains valid. */
function KanjiStudyCharacter({ entry, showReading, secondary = false }: {
  entry: KanjiEntry; showReading: boolean; secondary?: boolean
}) {
  return <span className="kanji-study-character-row">
    {showReading && <KanjiStudyReadingGroup type="onyomi" readings={entry.onyomi}/>}
    <span lang="ja" className={'kanji-study-character ' + (secondary ? 'study-answer-japanese' : 'study-japanese')}>{entry.character}</span>
    {showReading && <KanjiStudyReadingGroup type="kunyomi" readings={entry.kunyomi}/>}
  </span>
}

export default function KanjiStudyFace({ entry, direction, answer = false, showReading, location }: {
  entry: KanjiEntry
  direction: KanjiRecallDirection
  answer?: boolean
  showReading: boolean
  location: string
}) {
  const english = direction === 'english-recall'
  const japanese = answer ? !english : english
  return <>
    <span className="study-card-location">{location}</span>
    {japanese ? <KanjiStudyCharacter entry={entry} showReading={answer || showReading}/> :
      <span lang="en" className="study-answer-main">{entry.meaning}</span>}
    <span className="study-card-details kanji-study-card-details">
      {answer && english && <KanjiStudyCharacter entry={entry} showReading secondary/>}
      {!answer && !japanese && showReading && <KanjiStudyReadings entry={entry}/>}
      {answer && !english && <span lang="en" className="study-answer-secondary kanji-study-secondary-meaning">{entry.meaning}</span>}
      {entry.jlpt ? <span className={'grammar-jlpt ' + entry.jlpt.toLowerCase()}>{entry.jlpt}</span> :
        <span className="kanji-study-jlpt-empty" aria-label="No JLPT level">—</span>}
    </span>
  </>
}
