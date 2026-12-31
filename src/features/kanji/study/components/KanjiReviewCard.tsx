import StructuredReviewCard from '../../../../shared/study/components/StructuredReviewCard'
import type { StudyCardActionProps } from '../../../../shared/study/components/StudyCardActions'
import type { KanjiCardRecord } from '../../storage/kanjiRecords'
import type { KanjiEntry } from '../../types/kanji'
import KanjiStudyFace from './KanjiStudyFace'
import KanjiStudyDetails from './KanjiStudyDetails'
import type { KanjiReferenceProvider } from '../../reference/kanjiReferenceTypes'

export default function KanjiReviewCard({card,entry,revealed,showReading,location,rowHeight,locked,actions,onToggle,context}:{
  card:KanjiCardRecord;entry:KanjiEntry;revealed:boolean;showReading:boolean;location:string
  rowHeight?:number;locked:boolean;actions?:StudyCardActionProps;onToggle:()=>void;context?:KanjiReferenceProvider
}) {
  const face={entry,direction:card.direction,showReading,location}
  return <StructuredReviewCard prompt={<KanjiStudyFace {...face}/>} answer={<KanjiStudyFace {...face} answer/>}
    questionLabel={card.direction==='english-recall'?'What is the English meaning?':'What is the Japanese kanji?'}
    detailsLabel="Kanji details" details={<KanjiStudyDetails entry={entry} rowHeight={rowHeight} provider={context}/>}
    revealed={revealed} locked={locked} actions={actions} onToggle={onToggle}/>
}
