import type { StudyFormat } from '../types/study'

type RecallDirection = 'english-recall' | 'japanese-recall'
const BOTH_DIRECTIONS: readonly RecallDirection[] = ['english-recall','japanese-recall']

/** Flag filtering is independent of recall selection. Only Typed Answer
 * temporarily restricts the direction without overwriting the saved choice. */
export default function PracticeAnswerDirectionSelect({format,directions,onChange}:{
  format:StudyFormat
  directions:readonly RecallDirection[]
  onChange:(directions:readonly RecallDirection[])=>void
}){
  const typed=format==='typed'
  return <label>Answer in<select disabled={typed} value={typed?'japanese-recall':directions.length===2?'mixed':directions[0]} onChange={event=>{
    if(typed)return
    const choice=event.target.value
    if(choice==='mixed')onChange(BOTH_DIRECTIONS)
    else if(choice==='english-recall'||choice==='japanese-recall')onChange([choice])
  }}><option value="english-recall">English</option><option value="japanese-recall">Japanese</option><option value="mixed">Mixed</option></select></label>
}
