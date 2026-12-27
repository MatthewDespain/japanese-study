import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp } from 'lucide-react'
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
  /** A custom format can opt into answer details by rendering the supplied footer. */
  presentation?: ReactNode | ((answerFooter: ReactNode) => ReactNode)
  presentationRevealed?: boolean
  /** Optional answer-side disclosure; a stable key identifies the current details. */
  answerDetails?: { key: string; label: string; content: ReactNode }
  completion?: ReactNode
  canReveal?: boolean
  navigationStatus?: ReactNode
  cardActions?: StudyCardActionProps
}

export default function StudyWindow({ controller, content, emptyMessage, title = 'Practice session', controls, presentation, presentationRevealed = false, answerDetails, completion, canReveal = true, navigationStatus, cardActions }: Props) {
  const { session, index, previous, next, toggleAnswer } = controller
  const total = session.queue.length
  const panelId = useId()
  const [openKey, setOpenKey] = useState<string | null>(null)
  const detailsVisible = typeof presentation === 'function' ? presentationRevealed : !presentation && session.revealed
  const detailsKey = content && detailsVisible && !controller.finished && answerDetails ? answerDetails.key : null
  // Reset synchronously on conceal, navigation or a new study session.
  if (openKey !== null && openKey !== detailsKey) setOpenKey(null)
  const expanded = detailsKey !== null && detailsKey === openKey
  const footer = detailsKey !== null && answerDetails ? <StudyAnswerDetailsToggle label={answerDetails.label} panelId={panelId} expanded={expanded} onToggle={() => setOpenKey(expanded ? null : detailsKey)} /> : undefined
  if (controller.finished && completion) return <div className="study-window">{completion}{controls}</div>
  return (
    <div className="study-window study-practice-window">
      <div className="study-progress-header">
        <h3>{title}</h3>
        <span role="status">{index + 1} of {total} cards</span>
      </div>
      <progress className="study-progress" aria-label="Current card position" value={index + 1} max={Math.max(total, 1)} />
      {content ? <div className="study-card-stage"><div key={`${session.currentId}-${controller.motion}`} className={`study-card-entry${controller.direction === -1 ? ' study-enter-previous' : ' study-enter-next'}`}>{typeof presentation === 'function' ? presentation(footer) : presentation ?? <StudyCard {...content} actions={cardActions} answerFooter={footer} revealed={session.revealed} onToggle={toggleAnswer} />}</div></div> : (
        <div className="study-empty" role="status"><strong>No cards available</strong><span>{emptyMessage}</span></div>
      )}
      {detailsKey !== null && answerDetails && <StudyAnswerDetailsPanel id={panelId} expanded={expanded}>{answerDetails.content}</StudyAnswerDetailsPanel>}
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

export function StudyAnswerDetailsToggle({ label, panelId, expanded, onToggle }: { label: string; panelId: string; expanded: boolean; onToggle: () => void }) {
  return <button type="button" className="study-answer-details-toggle" aria-expanded={expanded} aria-controls={panelId} onClick={onToggle}>{label} {expanded ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}</button>
}

export function StudyAnswerDetailsPanel({ id, expanded, children }: { id: string; expanded: boolean; children: ReactNode }) {
  return <div id={id} className="study-answer-details-panel" hidden={!expanded}>{expanded && children}</div>
}
