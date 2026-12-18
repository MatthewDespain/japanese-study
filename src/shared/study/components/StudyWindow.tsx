import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import StudyCard from './StudyCard'
import type { StudyCardActionProps } from './StudyCardActions'
import ShowAnswerButton from './ShowAnswerButton'
import type { useStudySession } from '../hooks/useStudySession'

interface Props {
  controller: ReturnType<typeof useStudySession>
  content: { prompt: ReactNode; answer: ReactNode; questionLabel: string } | null
  emptyMessage: string
  title?: string
  controls?: ReactNode
  presentation?: ReactNode
  completion?: ReactNode
  canReveal?: boolean
  navigationStatus?: ReactNode
  cardActions?: StudyCardActionProps
}

export default function StudyWindow({ controller, content, emptyMessage, title = 'Practice session', controls, presentation, completion, canReveal = true, navigationStatus, cardActions }: Props) {
  const { session, index, previous, next, toggleAnswer } = controller
  const total = session.queue.length
  if (controller.finished && completion) return <div className="study-window">{completion}{controls}</div>
  return (
    <div className="study-window">
      <div className="study-progress-header">
        <h3>{title}</h3>
        <span role="status">{index + 1} of {total} cards</span>
      </div>
      <progress className="study-progress" aria-label="Current card position" value={index + 1} max={Math.max(total, 1)} />
      {content ? <div className="study-card-stage"><div key={`${session.currentId}-${controller.motion}`} className={`study-card-entry${controller.motion ? controller.direction === -1 ? ' study-enter-previous' : ' study-enter-next' : ''}`}>{presentation ?? <StudyCard {...content} actions={cardActions} revealed={session.revealed} onToggle={toggleAnswer} />}</div></div> : (
        <div className="study-empty" role="status"><strong>No cards available</strong><span>{emptyMessage}</span></div>
      )}
      <div className="study-navigation">
        <button type="button" data-study-navigation="true" className="primary-button study-step-button" disabled={index <= 0} onClick={previous}><ChevronLeft size={17} /> Previous</button>
        <div className="study-navigation-center">
          {canReveal && <ShowAnswerButton disabled={!content} revealed={session.revealed} onToggle={toggleAnswer} />}
          {navigationStatus}
        </div>
        <button type="button" data-study-navigation="true" className="primary-button study-step-button" disabled={index < 0 || (!completion && index >= total - 1)} onClick={next}>{index === total - 1 && completion ? 'Finish' : 'Next'} <ChevronRight size={17} /></button>
      </div>
      {controls}
    </div>
  )
}
