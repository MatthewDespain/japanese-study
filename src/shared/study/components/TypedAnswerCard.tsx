import { useId, useRef } from 'react'
import type { ReactNode } from 'react'
import StudyCard from './StudyCard'
import type { StudyCardActionProps } from './StudyCardActions'
import { normalizeTypedAnswer, typedInputAction } from '../engine/typedAnswer'
import type { TypedResponse } from '../engine/typedAnswer'

interface Props {
  prompt: ReactNode
  answer: ReactNode
  response: TypedResponse
  onChange: (value: string) => void
  onSubmit: () => void
  onNext: () => void
  actions?: StudyCardActionProps
}
export default function TypedAnswerCard({ prompt, answer, response, onChange, onSubmit, onNext, actions }: Props) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const composing = useRef(false)
  const submitted = response.result !== null
  const canSubmit = !submitted && !!normalizeTypedAnswer(response.text)
  return <div className="study-typed-answer">
    <StudyCard prompt={prompt} answer={answer} questionLabel="Recall the Japanese word" revealed={submitted} actions={actions} />
    <div className="study-typed-input-row">
      <label htmlFor={inputId}>Type your answer in Japanese</label>
      <input ref={inputRef} id={inputId} lang="ja" autoComplete="off" spellCheck={false} value={response.text} readOnly={submitted}
        className={submitted ? `study-typed-${response.result}` : undefined} aria-describedby={submitted ? `${inputId}-result` : undefined}
        onChange={event => onChange(event.target.value)}
        onCompositionStart={() => { composing.current = true }}
        onCompositionEnd={() => { composing.current = false }}
        onKeyDown={event => {
          if (composing.current) return
          const action = typedInputAction(event.nativeEvent, response)
          if (action === 'submit') { event.preventDefault(); onSubmit() }
          if (action === 'next') { event.preventDefault(); onNext() }
        }} />
      <button type="button" className="secondary-button study-typed-check" disabled={!canSubmit} onClick={() => { if (!composing.current && canSubmit) { onSubmit(); inputRef.current?.focus() } }}>Check Answer <kbd className="study-keycap">Enter</kbd></button>
    </div>
    <span id={`${inputId}-result`} className="study-mcq-announcement" role="status">{submitted ? response.result === 'correct' ? 'Correct!' : 'Incorrect. Correct answer shown on card.' : ''}</span>
  </div>
}
