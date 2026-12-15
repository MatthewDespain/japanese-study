import { CheckCircle, RotateCcw, ChevronLeft } from 'lucide-react'
import type { StudyFormat } from '../types/study'

interface Props {
  format: StudyFormat
  terms: number
  cardsStudied: number
  onBack: () => void
  correct: number
  incorrect: number
  onRestart: () => void
  onSwitch: () => void
}

export default function StudyCompletion({ format, terms, cardsStudied, onBack, correct, incorrect, onRestart, onSwitch }: Props) {
  return <section className="study-empty study-completion" aria-label="Session results">
    <CheckCircle size={38} className="study-completion-icon" />
    <h3>Practice complete!</h3>
    {format === 'flashcards' ? <div className="study-completion-stats"><div><strong>{terms}</strong><span>Terms completed</span></div><div><strong>{cardsStudied}</strong><span>Flashcards studied</span></div></div> :
      <div className="study-completion-stats"><div><strong className="study-completion-correct">{correct}</strong><span>Correct</span></div><div><strong className="study-completion-incorrect">{incorrect}</strong><span>Incorrect</span></div></div>}
    <div className="study-completion-actions">
      <button type="button" className="primary-button" onClick={onRestart}><RotateCcw size={16} /> Restart</button>
      <button type="button" className="secondary-button" onClick={onSwitch}>Restart with {format === 'flashcards' ? 'MCQ' : 'flashcards'}</button>
    </div>
    <div className="study-completion-back"><button type="button" className="secondary-button" onClick={onBack}><ChevronLeft size={16} /> Go back</button></div>
  </section>
}
