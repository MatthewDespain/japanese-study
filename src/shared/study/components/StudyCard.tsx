import type { ReactNode } from 'react'
import StudyCardActions from './StudyCardActions'
import type { StudyCardActionProps } from './StudyCardActions'

interface Props {
  prompt: ReactNode
  answer: ReactNode
  questionLabel: string
  revealed: boolean
  onToggle?: () => void
  actions?: StudyCardActionProps
}

export default function StudyCard({ prompt, answer, questionLabel, revealed, onToggle, actions }: Props) {
  const CardSurface = onToggle ? 'button' : 'div'
  return (
    <div className={`study-flashcard-shell${actions ? ' study-flashcard-with-actions' : ''}`}>
    <CardSurface type={onToggle ? 'button' : undefined} className={`study-flashcard${onToggle ? '' : ' study-flashcard-passive'}${revealed ? ' study-flashcard-revealed' : ''}`} aria-pressed={onToggle ? revealed : undefined} aria-label={onToggle ? revealed ? 'Show question' : questionLabel + '. Reveal answer' : undefined}
      onClick={onToggle}>
      <span className="study-card-rotor">
        <span className="study-card-face study-card-front" aria-hidden={revealed}><span className="study-card-content">{prompt}</span></span>
        <span className="study-card-face study-card-back" aria-hidden={!revealed}><span className="study-card-content">{answer}</span></span>
      </span>
    </CardSurface>
    {actions && <div className="study-card-action-perspective">
      <div className={`study-card-action-rotor${revealed ? ' study-card-action-rotor-revealed' : ''}`}>
        <div className="study-card-action-face" inert={revealed} aria-hidden={revealed}><StudyCardActions {...actions} /></div>
        <div className="study-card-action-face study-card-action-back" inert={!revealed} aria-hidden={!revealed}><StudyCardActions {...actions} /></div>
      </div>
    </div>}
    </div>
  )
}
