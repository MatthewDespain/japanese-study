import { useState } from 'react'
import type { CSSProperties } from 'react'
import { RotateCcw } from 'lucide-react'
import { DEFAULT_LIBRARY_ROW_HEIGHT, libraryRowMetrics } from '../../../../shared/library/rowDensity'
import { classicalRadicalSymbol, gradeLabel } from '../kanjiGradeOrder'
import { KANJI_REFERENCE_SOURCES } from '../kanjiReferenceProvider'
import { localKanjiReference } from '../localKanjiReference'
import { useKanjiReference } from '../hooks/useKanjiReference'
import type { ReferenceLoad } from '../hooks/useKanjiReference'
import type { KanjiDiagram, KanjiMetadata, KanjiReferenceProvider, RadicalClassification } from '../kanjiReferenceTypes'
import NotesPanel from '../../../../shared/library/notes/NotesPanel'
import KanjiStrokeDiagram from './KanjiStrokeDiagram'
import '../styles/kanjiReferenceDetails.css'

const classificationLabels:Record<RadicalClassification,string>={general:'General',jis:'JIS',nelson:'Nelson',tradit:'Traditional'}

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
export function KanjiReferenceContent({character,metadata,diagram,retry,notes,rowHeight=DEFAULT_LIBRARY_ROW_HEIGHT}:{
  character:string;metadata:ReferenceLoad<KanjiMetadata>;diagram:ReferenceLoad<KanjiDiagram>;retry:()=>void;notes?:string;rowHeight?:number
}) {
  const {detailScale,detailFontScale}=libraryRowMetrics(rowHeight)
  const m=metadata.kind==='ready'?metadata.value:undefined
  const d=diagram.kind==='ready'?diagram.value:undefined
  return <div className="kanji-reference-details" style={{'--kanji-detail-density':detailScale,'--kanji-detail-font-scale':detailFontScale} as CSSProperties}>
    <div className="kanji-reference-grid">
      <section className="kanji-reference-section">
        <h3>Stroke order</h3>
        {d?<StrokeExplorer key={character} diagram={d}/>:<ReferenceStatus state={diagram} missing="No stroke order diagram is available for this kanji."/>}
      </section>
      <div className="kanji-reference-facts">
        <section className="kanji-reference-section">
          <h3>Kanji information</h3>
          {m?<dl className="kanji-reference-metadata">
            <div><dt>Stroke count</dt><dd>{m.strokeCount}</dd></div>
            <div><dt>School grade</dt><dd>{gradeLabel(m)}</dd></div>
            <div><dt>Classical radical</dt><dd><span className="kanji-reference-radical" lang="ja">{classicalRadicalSymbol(m.radicalNumber)}</span> <span>(No. {m.radicalNumber})</span></dd></div>
          </dl>:<ReferenceStatus state={metadata} missing="No dictionary metadata is available for this kanji."/>}
          {d&&(!m||m.strokeCount!==d.paths.length)&&<p className="kanji-reference-status">Diagram strokes: {d.paths.length}{m?' (source counts differ).':'.'}</p>}
        </section>
        <section className="kanji-reference-section">
          <h3>Radicals</h3>
          {d?(d.radicals.length?<RadicalPreviews diagram={d}/>:<p className="kanji-reference-status">No radical annotations are available for this diagram.</p>):<ReferenceStatus state={diagram} missing="No diagram radical annotations are available."/>}
        </section>
      </div>
    </div>
    <NotesPanel className="kanji-reference-section" notes={notes}/>
    {(metadata.kind==='unavailable'||diagram.kind==='unavailable')&&<button type="button" className="secondary-button kanji-reference-retry" onClick={retry}>Retry reference data</button>}
    {(m||d)&&<footer className="kanji-reference-attribution">{m&&<SourceCredit source="metadata"/>}{d&&<SourceCredit source="diagrams"/>}</footer>}
  </div>
}

function StrokeExplorer({diagram}:{diagram:KanjiDiagram}) {
  const [replay,setReplay]=useState(0)
  return <div className="kanji-stroke-explorer">
    <KanjiStrokeDiagram key={replay} diagram={diagram} animate/>
    <button type="button" className="secondary-button kanji-stroke-replay" onClick={()=>setReplay(n=>n+1)}><RotateCcw size={15}/> Replay</button>
  </div>
}

function RadicalPreviews({diagram}:{diagram:KanjiDiagram}) {
  // Only the annotated strokes are colored, including disjoint stroke groups
  // and the source's single recoverable unlabelled radical annotation.
  return <ul className="kanji-radical-previews">{diagram.radicals.map((radical,i)=>
    <li key={i} className="kanji-radical-preview">
      <KanjiStrokeDiagram diagram={diagram} animate={false} highlighted={radical.strokes}/>
      <div><strong lang={radical.element?'ja':undefined}>{radical.element??'Unlabelled radical'}</strong>
        <span>{classificationLabels[radical.classification]} · {radical.strokes.length} {radical.strokes.length===1?'stroke':'strokes'}</span></div>
    </li>)}</ul>
}

/** Mount only on expansion; collapsed rows have no diagram trees or effects. */
export default function KanjiReferenceDetails({character,rowHeight,notes,provider=localKanjiReference}:{
  character:string;rowHeight?:number;notes?:string;provider?:KanjiReferenceProvider
}) {
  const state=useKanjiReference(provider,character)
  return <KanjiReferenceContent character={character} rowHeight={rowHeight} notes={notes} {...state}/>
}
