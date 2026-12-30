import type { CSSProperties } from 'react'
import type { KanjiDiagram } from '../kanjiReferenceTypes'

import { STROKE_DURATION_MS, STROKE_GAP_MS } from '../kanjiStrokePlayback'

/** Ordered source paths, not a font glyph. No raw SVG/HTML injection.
 * Native SVG pathLength makes each stroke animate regardless of its length. */
export default function KanjiStrokeDiagram({diagram,animate,highlighted,progress,showNumbers}:{diagram:KanjiDiagram;animate:boolean;highlighted?:readonly number[];progress?:number;showNumbers?:boolean}) {
  const selected=highlighted?new Set(highlighted):undefined
  return <svg className={'kanji-stroke-svg'+(animate?' kanji-stroke-animated':'')+(progress!==undefined?' kanji-stroke-controlled':'')} role="img"
    aria-label={diagram.character+' stroke order, '+diagram.paths.length+' strokes'+(selected?', selected component highlighted':'')}
    viewBox={diagram.viewBox.join(' ')} xmlns="http://www.w3.org/2000/svg">
    <g className="kanji-stroke-guide" aria-hidden="true" fill="none">
      <rect x={diagram.viewBox[0]} y={diagram.viewBox[1]} width={diagram.viewBox[2]} height={diagram.viewBox[3]}/>
      <path d={`M ${diagram.viewBox[0]+diagram.viewBox[2]/2} ${diagram.viewBox[1]} v ${diagram.viewBox[3]} M ${diagram.viewBox[0]} ${diagram.viewBox[1]+diagram.viewBox[3]/2} h ${diagram.viewBox[2]}`}/>
    </g>
    <g className="kanji-stroke-ghost" aria-hidden="true">{diagram.paths.map((path,i)=><path key={i} d={path}/>)}</g>
    <g className="kanji-stroke-ink">{diagram.paths.map((path,i)=><path key={i} d={path} pathLength={1}
      data-stroke={i+1} data-highlighted={selected?.has(i+1)?'true':undefined} data-dimmed={selected&&!selected.has(i+1)?'true':undefined}
      style={progress!==undefined?{strokeDasharray:1,strokeDashoffset:1-Math.max(0,Math.min(1,progress-i)),opacity:progress<=i?0:1}:animate?{'--stroke-delay':`${i*(STROKE_DURATION_MS+STROKE_GAP_MS)}ms`,'--stroke-duration':`${STROKE_DURATION_MS}ms`} as CSSProperties:undefined}/>)}</g>
    {showNumbers&&<g className="kanji-stroke-numbers" aria-hidden="true">{diagram.paths.map((path,i)=>{
      const match=path.match(/^[Mm]\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)[\s,]*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/)
      const [x,y]=diagram.strokeNumbers?.[i]??(match?[Number(match[1]),Number(match[2])]:[0,0])
      return <text key={i} x={Math.max(4,Math.min(105,x))} y={Math.max(8,Math.min(107,y))} data-stroke-number={i+1} data-active={progress!==undefined&&Math.ceil(progress)===i+1?'true':undefined}>{i+1}</text>
    })}</g>}
  </svg>
}
