import type { ReactNode } from 'react'
import type { KanjiEntry } from '../../types/kanji'
import type { KanjiRecallDirection } from '../../storage/kanjiRecords'
import '../styles/kanjiStudy.css'

type ReadingEntry = Pick<KanjiEntry, 'onyomi' | 'kunyomi'>

function KanjiStudyReadingGroup({ type, readings, showEmpty = false }: { type: 'onyomi' | 'kunyomi'; readings: readonly string[]; showEmpty?: boolean }) {
  if (!readings.length && !showEmpty) return null
  return <span className={'kanji-study-reading-group kanji-study-' + type}>
    <span className="kanji-study-reading-label">{type === 'onyomi' ? "On'yomi" : "Kun'yomi"}</span>
    <span lang="ja" className="kanji-study-reading-text">{readings.length ? readings.join(' / ') : '—'}</span>
  </span>
}

/** Shared three-track layout keeps the prompt centered even when a reading
 * is absent. The caller supplies only the center content, so an English
 * prompt never exposes the target Kanji. */
function KanjiStudyReadingRow({ entry, showReading, showEmptyReadings, meaning = false, children }: {
  entry: ReadingEntry; showReading: boolean; showEmptyReadings: boolean; meaning?: boolean; children: ReactNode
}) {
  return <span className={'kanji-study-character-row' + (meaning ? ' kanji-study-meaning-row' : '')}>
    {showReading && <KanjiStudyReadingGroup type="onyomi" readings={entry.onyomi} showEmpty={showEmptyReadings}/>}
    {children}
    {showReading && <KanjiStudyReadingGroup type="kunyomi" readings={entry.kunyomi} showEmpty={showEmptyReadings}/>}
  </span>
}

export function KanjiStudyCharacter({ entry, showReading, secondary = false, showEmptyReadings = false }: {
  entry: KanjiEntry; showReading: boolean; secondary?: boolean; showEmptyReadings?: boolean
}) {
  return <KanjiStudyReadingRow entry={entry} showReading={showReading} showEmptyReadings={showEmptyReadings}>
    <span lang="ja" className={'kanji-study-character ' + (secondary ? 'study-answer-japanese' : 'study-japanese')}>{entry.character}</span>
  </KanjiStudyReadingRow>
}

function KanjiStudyMeaning({ entry, showReading, showEmptyReadings }: {
  entry: KanjiEntry; showReading: boolean; showEmptyReadings: boolean
}) {
  // Let long meanings use the entire available width until a hint is requested.
  if (!showReading || (!entry.onyomi.length && !entry.kunyomi.length && !showEmptyReadings)) {
    return <span lang="en" className="study-answer-main">{entry.meaning}</span>
  }
  return <KanjiStudyReadingRow entry={entry} showReading showEmptyReadings={showEmptyReadings} meaning>
    <span lang="en" className="study-answer-main kanji-study-meaning">{entry.meaning}</span>
  </KanjiStudyReadingRow>
}

export default function KanjiStudyFace({ entry, direction, answer = false, showReading, location, showEmptyReadings = false }: {
  entry: KanjiEntry
  direction: KanjiRecallDirection
  answer?: boolean
  showReading: boolean
  location: string
  showEmptyReadings?: boolean
}) {
  const english = direction === 'english-recall'
  const japanese = answer ? !english : english
  return <>
    <span className="study-card-location">{location}</span>
    {japanese ? <KanjiStudyCharacter entry={entry} showReading={answer || showReading} showEmptyReadings={showEmptyReadings}/> :
      <KanjiStudyMeaning entry={entry} showReading={!answer && showReading} showEmptyReadings={showEmptyReadings}/>}
    <span className="study-card-details kanji-study-card-details">
      {answer && english && <KanjiStudyCharacter entry={entry} showReading secondary showEmptyReadings={showEmptyReadings}/>}
      {answer && !english && <span lang="en" className="study-answer-secondary kanji-study-secondary-meaning">{entry.meaning}</span>}
      {entry.jlpt ? <span className={'grammar-jlpt ' + entry.jlpt.toLowerCase()}>{entry.jlpt}</span> :
        <span className="kanji-study-jlpt-empty" aria-label="No JLPT level">—</span>}
    </span>
  </>
}
