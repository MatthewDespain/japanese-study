import StructuredReviewCard from '../../../../shared/study/components/StructuredReviewCard'
import type { StudyCardActionProps } from '../../../../shared/study/components/StudyCardActions'
import type { GrammarCardRecord } from '../../storage/grammarRecords'
import type { GrammarEntry } from '../../types/grammar'
import GrammarStudyFace from './GrammarStudyFace'
import GrammarStudyDetails from './GrammarStudyDetails'

export default function GrammarReviewCard({card,entry,revealed,showReading,location,rowHeight,locked,actions,onToggle}:{
  card:GrammarCardRecord;entry:GrammarEntry;revealed:boolean;showReading:boolean;location:string
  rowHeight?:number;locked:boolean;actions?:StudyCardActionProps;onToggle:()=>void
}) {
  const face={entry,direction:card.direction,showReading,location}
  return <StructuredReviewCard prompt={<GrammarStudyFace {...face}/>} answer={<GrammarStudyFace {...face} answer/>}
    questionLabel={card.direction==='english-recall'?'What is the English meaning?':'What is the Japanese grammar point?'}
    detailsLabel="Grammar details" details={<GrammarStudyDetails entry={entry} rowHeight={rowHeight}/>}
    revealed={revealed} locked={locked} actions={actions} onToggle={onToggle}/>
}
