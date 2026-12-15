import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import StudyCard from './StudyCard'
import type { useStudySession } from '../hooks/useStudySession'

interface Props {
  controller: ReturnType<typeof useStudySession>
  content: { prompt: ReactNode; answer: ReactNode; questionLabel: string } | null
  emptyMessage: string
  title?: string
  controls?: ReactNode
  presentation?: ReactNode
  completion?: ReactNode
}

export default function StudyWindow({ controller, content, emptyMessage, title = 'Practice session', controls, presentation, completion }: Props) {
  const { session, index, previous, next, toggleAnswer, restart } = controller
  const total = session.queue.length
  if (controller.finished && completion) return <div className="study-window">{completion}{controls}</div>
  return (
    <div className="study-window">
      <div className="study-progress-header">
        <h3>{title}</h3>
        <span role="status">{index + 1} of {total} cards</span>
      </div>
      <progress className="study-progress" aria-label="Current card position" value={index + 1} max={Math.max(total, 1)} />
      {content ? <div className="study-card-stage"><div key={`${session.currentId}-${controller.motion}`} className={`study-card-entry${controller.motion ? controller.direction === -1 ? ' study-enter-previous' : ' study-enter-next' : ''}`}>{presentation ?? <StudyCard {...content} revealed={session.revealed} onToggle={toggleAnswer} />}</div></div> : (
        <div className="study-empty" role="status"><strong>No cards available</strong><span>{emptyMessage}</span></div>
      )}
      <div className="study-navigation">
        <button type="button" className="primary-button study-step-button" disabled={index <= 0} onClick={previous}><ChevronLeft size={17} /> Previous</button>
        <button type="button" className="secondary-button" disabled={!total} onClick={restart}><RotateCcw size={15} /> Restart</button>
        <button type="button" className="primary-button study-step-button" disabled={index < 0 || (!completion && index >= total - 1)} onClick={next}>{index === total - 1 && completion ? 'Finish' : 'Next'} <ChevronRight size={17} /></button>
      </div>
      {controls}
    </div>
  )
}
