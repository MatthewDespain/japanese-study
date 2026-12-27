import { useId, useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import StudyCard from './StudyCard'
import type { StudyCardActionProps } from './StudyCardActions'
import { normalizeTypedAnswer, typedInputAction } from '../engine/typedAnswer'
import type { TypedResponse } from '../engine/typedAnswer'

interface Props {
  inputLabel?: string
  answerLanguage?: string
  questionLabel?: string
  prompt: ReactNode
  answer: ReactNode
  response: TypedResponse
  onChange: (value: string) => void
  onSubmit: () => void
  onNext: () => void
  actions?: StudyCardActionProps
  answerFooter?: ReactNode
}
export default function TypedAnswerCard({ inputLabel = 'Type your answer', answerLanguage, questionLabel = 'Recall the answer', prompt, answer, response, onChange, onSubmit, onNext, actions, answerFooter }: Props) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const composing = useRef(false)
  const submitted = response.result !== null
  const canSubmit = !submitted && !!normalizeTypedAnswer(response.text)
  // StudyWindow remounts this component on navigation. Restore the caret only
  // for an unanswered card; submitted responses stay read-only and unfocused.
  useLayoutEffect(() => {
    const input = inputRef.current
    if (!input) return
    if (submitted) {
      if (document.activeElement === input) input.blur()
    } else if (!document.querySelector('dialog[open], [aria-modal="true"]')) {
      input.focus({ preventScroll: true })
    }
  }, [submitted])
  function submit() {
    if (composing.current || !canSubmit) return
    onSubmit()
    inputRef.current?.blur()
  }
  return <div className="study-typed-answer">
    <StudyCard prompt={prompt} answer={answer} questionLabel={questionLabel} revealed={submitted} actions={actions} answerFooter={submitted ? answerFooter : undefined} />
    <div className="study-typed-input-row">
      <label htmlFor={inputId}>{inputLabel}</label>
      <input ref={inputRef} id={inputId} lang={answerLanguage} autoComplete="off" spellCheck={false} value={response.text} readOnly={submitted}
        className={submitted ? `study-typed-${response.result}` : undefined} aria-describedby={submitted ? `${inputId}-result` : undefined}
        onChange={event => onChange(event.target.value)}
        onCompositionStart={() => { composing.current = true }}
        onCompositionEnd={() => { composing.current = false }}
        onKeyDown={event => {
          if (composing.current) return
          const action = typedInputAction(event.nativeEvent, response)
          if (action === 'submit') { event.preventDefault(); submit() }
          if (action === 'next') { event.preventDefault(); onNext() }
        }} />
      <button type="button" className="secondary-button study-typed-check" disabled={!canSubmit} onClick={event => { if (!composing.current && canSubmit) { submit(); event.currentTarget.blur() } }}>Check Answer <kbd className="study-keycap">Enter</kbd></button>
    </div>
    <span id={`${inputId}-result`} className="study-mcq-announcement" role="status">{submitted ? response.result === 'correct' ? 'Correct!' : 'Incorrect. Correct answer shown on card.' : ''}</span>
  </div>
}
