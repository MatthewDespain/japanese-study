import { reducedMotionEnabled } from '../../../../shared/settings/appearance/appearanceRuntime'
import { useEffect, useState } from 'react'
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react'
import type { KanjiDiagram } from '../kanjiReferenceTypes'
import KanjiStrokeDiagram from './KanjiStrokeDiagram'
import { STROKE_CYCLE_MS as cycle, STROKE_GAP_MS, NORMAL_PLAYBACK_SPEED, nextPlaybackSpeed, strokeProgress } from '../kanjiStrokePlayback'

export default function KanjiStrokePlayer({diagram}:{diagram:KanjiDiagram}){
  const total=diagram.paths.length
  const end=total*cycle-STROKE_GAP_MS
  const [elapsed,setElapsed]=useState(0)
  const [playing,setPlaying]=useState(()=>!reducedMotionEnabled())
  const [speed,setSpeed]=useState<number>(NORMAL_PLAYBACK_SPEED)
  const progress=strokeProgress(elapsed,total)
  const finished=elapsed>=end
  useEffect(()=>{
    if(!playing||finished)return
    let previous=performance.now()
    let frame=0
    function tick(now:number){
      const delta=(now-previous)*speed
      previous=now
      setElapsed(old=>Math.min(end,old+delta))
      frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(frame)
  },[playing,finished,end,speed])
  function step(direction:number){
    setPlaying(false)
    const target=direction<0?Math.max(0,Math.ceil(progress)-1):Math.min(total,Math.floor(progress)+1)
    setElapsed(Math.min(end,target*cycle))
  }
  return <div className="kanji-stroke-explorer">
    <KanjiStrokeDiagram diagram={diagram} animate={false} progress={progress} showNumbers/>
    <span className="kanji-stroke-counter">Stroke {Math.ceil(progress)} / {total}</span>
    <div className="kanji-stroke-controls" role="group" aria-label="Stroke playback">
      <div className="kanji-stroke-control-row">
      <button type="button" className="secondary-button" aria-label="Previous stroke" title="Previous stroke" disabled={progress===0} onClick={()=>step(-1)}><SkipBack size={15}/></button>
      <button type="button" className="secondary-button" aria-label={playing&&!finished?'Pause stroke animation':'Play stroke animation'} onClick={()=>{if(finished){setElapsed(0);setPlaying(true)}else setPlaying(!playing)}}>{playing&&!finished?<Pause size={15}/>:<Play size={15}/>}</button>
      <button type="button" className="secondary-button" aria-label="Next stroke" title="Next stroke" disabled={progress>=total} onClick={()=>step(1)}><SkipForward size={15}/></button>
      </div>
      <div className="kanji-stroke-control-row">
      <button type="button" className="secondary-button" aria-label="Replay" title="Replay" onClick={()=>{setElapsed(0);setPlaying(true)}}><RotateCcw size={15}/></button>
      <button type="button" className="secondary-button kanji-stroke-speed" aria-label={'Stroke animation speed: '+speed+'×'} title="Change playback speed" onClick={()=>setSpeed(nextPlaybackSpeed)}>{speed}×</button>
      </div>
    </div>
  </div>
}
