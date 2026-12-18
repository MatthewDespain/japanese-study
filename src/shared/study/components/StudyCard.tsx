import type { ReactNode } from 'react'
import StudyCardActions from './StudyCardActions'
import type { StudyCardActionProps } from './StudyCardActions'

interface Props {
  prompt: ReactNode
  answer: ReactNode
  questionLabel: string
  revealed: boolean
  onToggle: () => void
  actions?: StudyCardActionProps
}

export default function StudyCard({ prompt, answer, questionLabel, revealed, onToggle, actions }: Props) {
  return (
    <div className={`study-flashcard-shell${actions ? ' study-flashcard-with-actions' : ''}`}>
    <button type="button" className={`study-flashcard${revealed ? ' study-flashcard-revealed' : ''}`} aria-pressed={revealed} aria-label={revealed ? 'Show question' : questionLabel + '. Reveal answer'}
      onClick={onToggle}>
      <span className="study-card-rotor">
        <span className="study-card-face study-card-front" aria-hidden={revealed}><span className="study-card-content">{prompt}</span></span>
        <span className="study-card-face study-card-back" aria-hidden={!revealed}><span className="study-card-content">{answer}</span></span>
      </span>
    </button>
    {actions && <StudyCardActions {...actions} />}
    </div>
  )
}
