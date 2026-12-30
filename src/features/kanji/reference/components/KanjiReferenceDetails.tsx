import type { CSSProperties } from 'react'
import { DEFAULT_LIBRARY_ROW_HEIGHT, libraryRowMetrics } from '../../../../shared/library/rowDensity'
import { gradeLabel } from '../kanjiGradeOrder'
import { KANJI_REFERENCE_SOURCES } from '../kanjiReferenceProvider'
import { localKanjiReference } from '../localKanjiReference'
import { useKanjiReference } from '../hooks/useKanjiReference'
import type { ReferenceLoad } from '../hooks/useKanjiReference'
import type { KanjiDiagram, KanjiMetadata, KanjiReferenceProvider } from '../kanjiReferenceTypes'
import NotesPanel from '../../../../shared/library/notes/NotesPanel'
import KanjiStrokePlayer from './KanjiStrokePlayer'
import KanjiComponentTree from './KanjiComponentTree'
import type { ComponentNavigation } from './KanjiComponentTree'
import '../styles/kanjiReferenceDetails.css'

function ReferenceStatus({state,missing}:{state:ReferenceLoad<unknown>;missing:string}) {
  if(state.kind==='loading')return <p className="kanji-reference-status" role="status">Loading reference data…</p>
  if(state.kind==='missing')return <p className="kanji-reference-status">{missing}</p>
  if(state.kind==='unavailable')return <p className="kanji-reference-status" role="status">Reference data unavailable. Verify the local reference assets and retry.</p>
  return null
}

function SourceCredit({source}:{source:keyof typeof KANJI_REFERENCE_SOURCES}) {
  const item=KANJI_REFERENCE_SOURCES[source]
  return <span><a href={item.url} target="_blank" rel="noreferrer">{item.name}</a> · {item.copyright} · <a href={item.licenseUrl} target="_blank" rel="noreferrer">{item.license}</a></span>
}

/** Presentation is independent of the library and can be used in later
 * Practice/Review answer-side detail panels. */
export function KanjiReferenceContent({character,metadata,diagram,retry,notes,navigation,rowHeight=DEFAULT_LIBRARY_ROW_HEIGHT}:{
  character:string;metadata:ReferenceLoad<KanjiMetadata>;diagram:ReferenceLoad<KanjiDiagram>;retry:()=>void;notes?:string;navigation?:ComponentNavigation;rowHeight?:number
}) {
  const {detailScale,detailFontScale}=libraryRowMetrics(rowHeight)
  const m=metadata.kind==='ready'?metadata.value:undefined
  const d=diagram.kind==='ready'?diagram.value:undefined
  return <div className="kanji-reference-details" style={{'--kanji-detail-density':detailScale,'--kanji-detail-font-scale':detailFontScale} as CSSProperties}>
    <div className="kanji-reference-grid">
      <section className="kanji-reference-section">
        <h3>Stroke order</h3>
        {d?<KanjiStrokePlayer key={character} diagram={d}/>:<ReferenceStatus state={diagram} missing="No stroke order diagram is available for this kanji."/>}
      </section>
      <div className="kanji-reference-facts">
        <section className="kanji-reference-section">
          <h3>Kanji information</h3>
          {m?<dl className="kanji-reference-metadata">
            <div><dt>Stroke count</dt><dd>{m.strokeCount}</dd></div>
            <div><dt>School grade</dt><dd>{gradeLabel(m)}</dd></div>
            <div><dt>Frequency</dt><dd>{m.frequencyRank===undefined?'Rebuild reference data':m.frequencyRank===null?'Unranked':'#'+m.frequencyRank}</dd></div>
          </dl>:<ReferenceStatus state={metadata} missing="No dictionary metadata is available for this kanji."/>}
          {d&&(!m||m.strokeCount!==d.paths.length)&&<p className="kanji-reference-status">Diagram strokes: {d.paths.length}{m?' (source counts differ).':'.'}</p>}
        </section>
        <section className="kanji-reference-section">
          <h3>Components</h3>
          {d?<KanjiComponentTree key={character} diagram={d} navigation={navigation}/>:<ReferenceStatus state={diagram} missing="No component decomposition is available."/>}
        </section>
      </div>
    </div>
    <NotesPanel className="kanji-reference-section" notes={notes}/>
    {(metadata.kind==='unavailable'||diagram.kind==='unavailable')&&<button type="button" className="secondary-button kanji-reference-retry" onClick={retry}>Retry reference data</button>}
    {(m||d)&&<footer className="kanji-reference-attribution">{m&&<SourceCredit source="metadata"/>}{d&&<SourceCredit source="diagrams"/>}</footer>}
  </div>
}

/** Mount only on expansion; collapsed rows have no diagram trees or effects. */
export default function KanjiReferenceDetails({character,rowHeight,notes,navigation,provider=localKanjiReference}:{
  character:string;rowHeight?:number;notes?:string;navigation?:ComponentNavigation;provider?:KanjiReferenceProvider
}) {
  const state=useKanjiReference(provider,character)
  return <KanjiReferenceContent character={character} rowHeight={rowHeight} notes={notes} navigation={navigation} {...state}/>
}
