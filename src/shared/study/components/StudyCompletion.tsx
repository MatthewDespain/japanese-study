import { CheckCircle, RotateCcw, ChevronLeft } from 'lucide-react'
import type { StudyFormat } from '../types/study'

interface Props {
  format: StudyFormat
  terms: number
  cardsStudied: number
  onBack: () => void
  correct: number
  incorrect: number
  unanswered?: number
  onRestart: () => void
  onSwitch?: () => void
  retryRound?: number
  onRetry?: () => void
}

export default function StudyCompletion({ format, terms, cardsStudied, onBack, correct, incorrect, unanswered, onRestart, onSwitch, retryRound = 0, onRetry }: Props) {
  return <section className="study-empty study-completion" aria-label="Session results">
    <CheckCircle size={38} className="study-completion-icon" />
    <h3>{retryRound ? `Retry ${retryRound} complete!` : 'Practice complete!'}</h3>
    {format === 'flashcards' ? <div className="study-completion-stats"><div><strong>{terms}</strong><span>Terms completed</span></div><div><strong>{cardsStudied}</strong><span>Flashcards studied</span></div></div> :
      <div className="study-completion-stats"><div><strong className="study-completion-correct">{correct}</strong><span>Correct</span></div><div><strong className="study-completion-incorrect">{incorrect}</strong><span>Incorrect</span></div>{unanswered !== undefined && <div><strong>{unanswered}</strong><span>Unanswered</span></div>}</div>}
    {format !== 'flashcards' && onRetry && incorrect > 0 && <div className="study-completion-actions"><button type="button" className="primary-button" onClick={onRetry}><RotateCcw size={16} /> Retry {incorrect} incorrect {incorrect === 1 ? 'answer' : 'answers'}</button></div>}
    {retryRound > 0 && incorrect === 0 && unanswered === 0 && <p role="status">All cards in this retry round answered correctly!</p>}
    <div className="study-completion-actions">
      <button type="button" className="primary-button" onClick={onRestart}><RotateCcw size={16} /> {retryRound ? 'Restart full session' : 'Restart'}</button>
      {onSwitch && <button type="button" className="secondary-button study-restart-button" onClick={onSwitch}>Restart with {format === 'flashcards' ? 'MCQ' : 'flashcards'}</button>}
    </div>
    <div className="study-completion-back"><button type="button" className="secondary-button" onClick={onBack}><ChevronLeft size={16} /> Go back</button></div>
  </section>
}
