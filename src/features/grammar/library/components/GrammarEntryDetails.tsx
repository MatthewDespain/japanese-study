import InlineFuriganaText from '../../../../shared/japanese/InlineFuriganaText'
import type { GrammarEntry } from '../../types/grammar'
import { formationLabel } from '../utils/grammarLibraryView'
import GrammarExplanation from './GrammarExplanation'

export default function GrammarEntryDetails({ entry, onEdit }: { entry: GrammarEntry; onEdit: () => void }) {
  return <div className="grammar-details">
    <section><h3>Formation</h3><dl className="grammar-formation-details">
      {entry.formations.map(row => <div key={row.id}><dt><InlineFuriganaText text={formationLabel(row)} /></dt><dd><InlineFuriganaText text={row.rule} /></dd></div>)}
    </dl></section>
    {entry.explanation && <section><h3>Explanation</h3><GrammarExplanation text={entry.explanation} /></section>}
    {!!entry.examples.length && <section><h3>Example sentences</h3><ul className="grammar-examples">
      {entry.examples.map(example => <li key={example.id}><div lang="ja"><InlineFuriganaText text={example.japanese} /></div>{example.english && <p><InlineFuriganaText text={example.english} /></p>}</li>)}
    </ul></section>}
    <div className="grammar-detail-footer"><span>JLPT: {entry.jlpt ?? 'Unspecified'}</span><button type="button" className="secondary-button" onClick={onEdit}>Edit grammar</button></div>
  </div>
}
