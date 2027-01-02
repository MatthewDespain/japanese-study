import { layoutPixels } from '../../../../shared/settings/appearance/appearanceRuntime'
import { useLayoutEffect, useRef, useState } from 'react'

import { fitReadingCount } from '../utils/fitReadingCount'

export default function KanjiReadings({readings,label}:{readings:readonly string[];label:string}) {
  const box=useRef<HTMLDivElement>(null)
  const measure=useRef<HTMLDivElement>(null)
  const [count,setCount]=useState(1)
  const [expanded,setExpanded]=useState(false)
  useLayoutEffect(()=>{
    const el=box.current, ruler=measure.current
    if(!el||!ruler)return
    const resize=()=>{
      const widths=Array.from(ruler.querySelectorAll<HTMLElement>('[data-reading]'),item=>layoutPixels(item.getBoundingClientRect().width))
      const toggle=layoutPixels(ruler.querySelector<HTMLElement>('[data-toggle]')?.getBoundingClientRect().width??0)
      const gap=parseFloat(getComputedStyle(el).columnGap)||0
      setCount(fitReadingCount(el.clientWidth,widths,toggle,gap))
    }
    resize()
    const observer=new ResizeObserver(resize)
    observer.observe(el);observer.observe(ruler)
    return ()=>observer.disconnect()
  },[readings])
  if(!readings.length)return <span className="kanji-muted">—</span>
  const visible=Math.min(count,readings.length),remaining=readings.length-visible
  return <div ref={box} className={'kanji-readings'+(expanded?' expanded':'')} onKeyDown={e=>{if(e.key==='Escape'&&expanded){e.preventDefault();setExpanded(false)}}}>
    <div className="kanji-reading-measure" aria-hidden="true"><div ref={measure} className="kanji-reading-ruler">
      {readings.map((r,index)=><span key={r} data-reading lang="ja">{index>0?"/ ":null}{r}</span>)}
      <span data-toggle className="library-folder-overflow-toggle">+{readings.length}</span>
    </div></div>
    {(expanded?readings:readings.slice(0,visible)).map((r,index)=><span key={r} className="kanji-reading" lang="ja">{index>0?"/ ":null}{r}</span>)}
    {remaining>0&&<button type="button" className="library-folder-overflow-toggle" aria-expanded={expanded} aria-label={(expanded?'Hide':'Show')+' '+remaining+' additional '+label+' readings'} onClick={()=>setExpanded(v=>!v)}>{expanded?'−':'+'}{remaining}</button>}
  </div>
}
