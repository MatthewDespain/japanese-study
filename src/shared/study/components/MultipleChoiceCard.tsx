import type { ReactNode } from 'react'
import StudyCardActions from './StudyCardActions'
import type { StudyCardActionProps } from './StudyCardActions'
import type { MultipleChoiceQuestion, StudyChoice } from '../engine/multipleChoice'
import { studyChoiceResult } from '../engine/multipleChoice'

export default function MultipleChoiceCard({ question, prompt, selected, onSelect, answerLanguage, renderChoice, actions, answerFooter }: { question: MultipleChoiceQuestion; prompt: ReactNode; selected: string | null; onSelect: (id: string) => void; answerLanguage?: string; renderChoice?: (choice: StudyChoice) => ReactNode; actions?: StudyCardActionProps; answerFooter?: ReactNode }) {
  const result = studyChoiceResult(question, selected)
  return <div className="study-mcq">
    <div className="study-flashcard-shell study-mcq-managed-prompt">
      <div className={`study-mcq-prompt study-card-content${actions ? ' study-mcq-prompt-with-actions' : ''}`}>{prompt}</div>
      {actions && <StudyCardActions {...actions} />}
      {result !== null && answerFooter && <div className="study-card-answer-footer">{answerFooter}</div>}
    </div>
    <div className="study-mcq-options" role="group" aria-label="Answer choices">
      {question.choices.map((choice, index) => <button type="button" key={choice.id} disabled={result !== null} aria-keyshortcuts={result === null ? String(index + 1) : undefined} className={`study-mcq-option${result && choice.id === question.correctId ? ' study-mcq-correct' : result && choice.id === selected ? ' study-mcq-incorrect' : ''}`} onClick={() => onSelect(choice.id)}>
        <kbd>{index+1}</kbd><span lang={answerLanguage}>{renderChoice ? renderChoice(choice) : choice.label}</span>{result && choice.id === question.correctId && <><span className="study-mcq-mark" aria-hidden="true">✓</span><span className="study-mcq-announcement">Correct answer</span></>}{result === 'incorrect' && choice.id === selected && <><span className="study-mcq-mark" aria-hidden="true">✕</span><span className="study-mcq-announcement">Your incorrect answer</span></>}
      </button>)}
    </div>
    <span className="study-mcq-announcement" role="status">{result === 'correct' ? 'Correct!' : result === 'incorrect' ? `Incorrect. Correct answer: ${question.choices.find(choice => choice.id === question.correctId)?.label ?? ''}` : ''}</span>
  </div>
}
