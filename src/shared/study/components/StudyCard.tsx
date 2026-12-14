import type { ReactNode } from 'react'

interface Props {
  prompt: ReactNode
  answer: ReactNode
  questionLabel: string
  revealed: boolean
  onToggle: () => void
}

export default function StudyCard({ prompt, answer, questionLabel, revealed, onToggle }: Props) {
  return (
    <button type="button" className="study-flashcard" aria-pressed={revealed}
      onClick={onToggle}>
      <span className="study-card-label">{revealed ? 'Answer' : questionLabel}</span>
      <span className="study-card-content">{revealed ? answer : prompt}</span>
      <span className="study-card-label">Click to {revealed ? 'show question' : 'reveal answer'}</span>
    </button>
  )
}
