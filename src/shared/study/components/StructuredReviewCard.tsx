import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import StudyCard from './StudyCard'
import type { StudyCardActionProps } from './StudyCardActions'
import { StudyAnswerDetailsPanel, StudyAnswerDetailsToggle } from './StudyWindow'

/** The answer-only disclosure is a sibling of the flip target. Its content
 * is not mounted until explicitly expanded, and conceal closes it. */
export default function StructuredReviewCard({ prompt, answer, questionLabel, detailsLabel, details, revealed, locked, actions, onToggle }: {
  prompt:ReactNode; answer:ReactNode; questionLabel:string; detailsLabel:string; details:ReactNode
  revealed:boolean; locked:boolean; actions?:StudyCardActionProps; onToggle:()=>void
}) {
  const panelId=useId()
  const [expanded,setExpanded]=useState(false)
  if(expanded&&!revealed)setExpanded(false)
  const visible=revealed
  return <>
    <div className="study-card-stage"><div className="study-card-entry study-enter-next">
      <StudyCard prompt={prompt} answer={answer}
        questionLabel={questionLabel}
        revealed={revealed} onToggle={onToggle} disabled={locked} actions={actions}
        answerFooter={visible?<StudyAnswerDetailsToggle label={detailsLabel} panelId={panelId} expanded={expanded} onToggle={()=>setExpanded(v=>!v)}/>:undefined}/>
    </div></div>
    {visible&&<StudyAnswerDetailsPanel id={panelId} expanded={expanded}>{details}</StudyAnswerDetailsPanel>}
  </>
}
