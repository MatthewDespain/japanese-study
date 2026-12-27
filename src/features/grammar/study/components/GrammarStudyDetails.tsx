import GrammarEntryDetails from '../../library/components/GrammarEntryDetails'
import type { GrammarEntry } from '../../types/grammar'

/** Grammar-only content; shared StudyWindow owns the answer-side disclosure. */
export default function GrammarStudyDetails({ entry, rowHeight }: { entry: GrammarEntry; rowHeight?: number }) {
  return <div className="grammar-study-details"><GrammarEntryDetails entry={entry} rowHeight={rowHeight} /></div>
}
