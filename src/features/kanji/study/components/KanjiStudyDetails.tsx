import KanjiReferenceDetails from '../../reference/components/KanjiReferenceDetails'
import type { KanjiReferenceProvider } from '../../reference/kanjiReferenceTypes'
import type { KanjiEntry } from '../../types/kanji'

/** The shared disclosure panel mounts this component only after expansion.
 * Component navigation is deliberately omitted to preserve the active session. */
export default function KanjiStudyDetails({ entry, rowHeight, provider }: {
  entry: KanjiEntry; rowHeight?: number; provider?: KanjiReferenceProvider
}) {
  return <div className="kanji-study-details" data-study-local-keys>
    <KanjiReferenceDetails key={entry.character} character={entry.character} notes={entry.notes} rowHeight={rowHeight} provider={provider}/>
  </div>
}
