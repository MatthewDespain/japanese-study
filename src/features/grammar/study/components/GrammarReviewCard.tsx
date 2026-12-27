import { useId, useState } from 'react'
import StudyCard from '../../../../shared/study/components/StudyCard'
import type { StudyCardActionProps } from '../../../../shared/study/components/StudyCardActions'
import { StudyAnswerDetailsPanel, StudyAnswerDetailsToggle } from '../../../../shared/study/components/StudyWindow'
import type { GrammarCardRecord } from '../../storage/grammarRecords'
import type { GrammarEntry } from '../../types/grammar'
import GrammarStudyFace from './GrammarStudyFace'
import GrammarStudyDetails from './GrammarStudyDetails'

/** Reuse the Practice faces, disclosure, and shared animated card. Only the
 * answer side exposes grammar details; the disclosure is not a flip target. */
export default function GrammarReviewCard({ card, entry, revealed, showReading, location, rowHeight, locked, actions, onToggle }: {
  card: GrammarCardRecord; entry: GrammarEntry; revealed: boolean; showReading: boolean; location: string
  rowHeight?: number; locked: boolean; actions?: StudyCardActionProps; onToggle:()=>void
}) {
  const panelId=useId()
  const [expanded,setExpanded]=useState(false)
  const hasDetails=!!(entry.formations.length||entry.explanation||entry.examples.length)
  if(expanded&&(!revealed||!hasDetails))setExpanded(false)
  const visible=revealed&&hasDetails
  const face={entry,direction:card.direction,showReading,location}
  return <>
    <div className="study-card-stage"><div className="study-card-entry study-enter-next">
      <StudyCard prompt={<GrammarStudyFace {...face}/>} answer={<GrammarStudyFace {...face} answer/>}
        questionLabel={card.direction==='english-recall'?'What is the English meaning?':'What is the Japanese grammar point?'}
        revealed={revealed} onToggle={onToggle} disabled={locked} actions={actions}
        answerFooter={visible?<StudyAnswerDetailsToggle label="Grammar details" panelId={panelId} expanded={expanded} onToggle={()=>setExpanded(v=>!v)}/>:undefined}/>
    </div></div>
    {visible&&<StudyAnswerDetailsPanel id={panelId} expanded={expanded}><GrammarStudyDetails entry={entry} rowHeight={rowHeight}/></StudyAnswerDetailsPanel>}
  </>
}
