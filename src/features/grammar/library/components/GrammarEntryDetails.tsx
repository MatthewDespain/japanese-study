import type { CSSProperties } from 'react'
import { DEFAULT_LIBRARY_ROW_HEIGHT, libraryRowMetrics } from '../../../../shared/library/rowDensity'
import '../styles/grammarDetails.css'
import InlineFuriganaText from '../../../../shared/japanese/InlineFuriganaText'
import type { GrammarEntry } from '../../types/grammar'
import { formationLabel } from '../utils/grammarLibraryView'
import GrammarExplanation from './GrammarExplanation'

export default function GrammarEntryDetails({ entry, rowHeight = DEFAULT_LIBRARY_ROW_HEIGHT }: { entry: GrammarEntry; rowHeight?: number }) {
  const {detailScale,detailFontScale}=libraryRowMetrics(rowHeight)
  return <div className="grammar-details" style={{ '--grammar-detail-density': detailScale, '--grammar-detail-font-scale': detailFontScale } as CSSProperties}>
    {!!entry.formations.length && <section className="grammar-detail-section"><h3>Formation</h3><dl className="grammar-formation-details">
      {entry.formations.map(row => <div key={row.id}><dt><InlineFuriganaText text={formationLabel(row)} /></dt><dd><InlineFuriganaText text={row.rule} /></dd></div>)}
    </dl></section>}
    {entry.explanation && <section className="grammar-detail-section"><h3>Description</h3><GrammarExplanation text={entry.explanation} /></section>}
    {!!entry.examples.length && <section className="grammar-detail-section"><h3>Examples</h3><ul className="grammar-examples" role="list">
      {entry.examples.map(example => <li key={example.id}><div lang="ja"><InlineFuriganaText text={example.japanese} /></div>{example.english && <p><InlineFuriganaText text={example.english} /></p>}</li>)}
    </ul></section>}
    {!entry.formations.length && !entry.explanation && !entry.examples.length && <p className="grammar-muted">No additional information.</p>}
  </div>
}
