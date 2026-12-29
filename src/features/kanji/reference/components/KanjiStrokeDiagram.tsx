import type { CSSProperties } from 'react'
import type { KanjiDiagram } from '../kanjiReferenceTypes'

export const STROKE_DURATION_MS = 450
export const STROKE_GAP_MS = 100

/** Ordered source paths, not a font glyph. No raw SVG/HTML injection.
 * Native SVG pathLength makes each stroke animate regardless of its length. */
export default function KanjiStrokeDiagram({diagram,animate,highlighted}:{diagram:KanjiDiagram;animate:boolean;highlighted?:readonly number[]}) {
  const selected=highlighted?new Set(highlighted):undefined
  return <svg className={'kanji-stroke-svg'+(animate?' kanji-stroke-animated':'')} role="img"
    aria-label={diagram.character+' stroke order, '+diagram.paths.length+' strokes'+(selected?', selected radical highlighted':'')}
    viewBox={diagram.viewBox.join(' ')} xmlns="http://www.w3.org/2000/svg">
    <g className="kanji-stroke-guide" aria-hidden="true" fill="none">
      <rect x={diagram.viewBox[0]} y={diagram.viewBox[1]} width={diagram.viewBox[2]} height={diagram.viewBox[3]}/>
      <path d={`M ${diagram.viewBox[0]+diagram.viewBox[2]/2} ${diagram.viewBox[1]} v ${diagram.viewBox[3]} M ${diagram.viewBox[0]} ${diagram.viewBox[1]+diagram.viewBox[3]/2} h ${diagram.viewBox[2]}`}/>
    </g>
    <g className="kanji-stroke-ghost" aria-hidden="true">{diagram.paths.map((path,i)=><path key={i} d={path}/>)}</g>
    <g className="kanji-stroke-ink">{diagram.paths.map((path,i)=><path key={i} d={path} pathLength={1}
      data-stroke={i+1} data-highlighted={selected?.has(i+1)?'true':undefined} data-dimmed={selected&&!selected.has(i+1)?'true':undefined}
      style={animate?{'--stroke-delay':`${i*(STROKE_DURATION_MS+STROKE_GAP_MS)}ms`,'--stroke-duration':`${STROKE_DURATION_MS}ms`} as CSSProperties:undefined}/>)}</g>
  </svg>
}
