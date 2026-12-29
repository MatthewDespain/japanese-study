import { useId, useState } from 'react'
import StudyCard from '../../../../shared/study/components/StudyCard'
import type { StudyCardActionProps } from '../../../../shared/study/components/StudyCardActions'
import { StudyAnswerDetailsPanel, StudyAnswerDetailsToggle } from '../../../../shared/study/components/StudyWindow'
import type { VocabularyWord, VocabularyCard } from '../../types/vocab'
import VocabularyStudyFace from './VocabularyStudyFace'
import VocabularyStudyDetails from './VocabularyStudyDetails'

export default function VocabularyReviewCard({card, word, revealed, showReading, location, rowHeight, actions, onToggle}: {
  card: VocabularyCard; word: VocabularyWord; revealed: boolean; showReading: boolean; location: string
  rowHeight?: number; actions?: StudyCardActionProps; onToggle: () => void
}) {
  const panelId = useId()
  const [expanded, setExpanded] = useState(false)
  // Review always exposes the Notes panel after revealing, even for empty notes.
  const visible = revealed
  if (expanded && !visible) setExpanded(false)
  const face = {word, direction: card.direction, showReading, location}
  return <>
    <div className="study-card-stage"><div className="study-card-entry study-enter-next">
      <StudyCard actions={actions} prompt={<VocabularyStudyFace {...face}/>} answer={<VocabularyStudyFace {...face} answer/>}
        questionLabel={card.direction === 'english-recall' ? 'What is the English meaning?' : 'What is the Japanese word?'}
        revealed={revealed} onToggle={onToggle}
        answerFooter={visible ? <StudyAnswerDetailsToggle label="Vocabulary details" panelId={panelId} expanded={expanded} onToggle={()=>setExpanded(old=>!old)}/> : undefined}/>
    </div></div>
    {visible && <StudyAnswerDetailsPanel id={panelId} expanded={expanded}><VocabularyStudyDetails word={word} rowHeight={rowHeight}/></StudyAnswerDetailsPanel>}
  </>
}
