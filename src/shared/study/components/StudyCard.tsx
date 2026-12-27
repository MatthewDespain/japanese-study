import { useId } from 'react'
import type { ReactNode } from 'react'
import StudyCardActions from './StudyCardActions'
import type { StudyCardActionProps } from './StudyCardActions'

interface Props {
  prompt: ReactNode
  answer: ReactNode
  questionLabel: string
  revealed: boolean
  onToggle?: () => void
  disabled?: boolean
  actions?: StudyCardActionProps
  answerFooter?: ReactNode
}

export default function StudyCard({ prompt, answer, questionLabel, revealed, onToggle, actions, answerFooter, disabled }: Props) {
  const id = useId()
  const frontId = id + '-front'
  const backId = id + '-back'
  const instructionsId = id + '-instructions'
  const CardSurface = onToggle ? 'button' : 'div'
  return (
    <div className={`study-flashcard-shell${actions ? ' study-flashcard-with-actions' : ''}${answerFooter ? ' study-flashcard-with-answer-footer' : ''}`}>
    <CardSurface type={onToggle ? 'button' : undefined} className={`study-flashcard${onToggle ? '' : ' study-flashcard-passive'}${revealed ? ' study-flashcard-revealed' : ''}`} aria-pressed={onToggle ? revealed : undefined} aria-labelledby={onToggle ? revealed ? backId : frontId : undefined} aria-describedby={onToggle ? instructionsId : undefined}
      disabled={onToggle ? disabled : undefined} onClick={onToggle}>
      <span className="study-card-rotor">
        <span id={frontId} className="study-card-face study-card-front" aria-hidden={revealed}><span className="study-card-content">{prompt}</span></span>
        <span id={backId} className="study-card-face study-card-back" aria-hidden={!revealed}><span className="study-card-content">{answer}</span></span>
      </span>
    </CardSurface>
    {onToggle && <span id={instructionsId} hidden>{revealed ? 'Show question' : questionLabel + '. Reveal answer'}</span>}
    {(actions || answerFooter) && <div className="study-card-action-perspective">
      <div className={`study-card-action-rotor${revealed ? ' study-card-action-rotor-revealed' : ''}`}>
        <div className="study-card-action-face" inert={revealed} aria-hidden={revealed}>{actions && <StudyCardActions {...actions} />}</div>
        <div className="study-card-action-face study-card-action-back" inert={!revealed} aria-hidden={!revealed}>{actions && <StudyCardActions {...actions} />}{answerFooter && <div className="study-card-answer-footer">{answerFooter}</div>}</div>
      </div>
    </div>}
    </div>
  )
}
