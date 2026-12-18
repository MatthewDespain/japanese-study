import { incorrectStudyIds } from './retry'
import { submitStudyChoice, studyChoiceResult } from './multipleChoice'
import type { MultipleChoiceQuestion } from './multipleChoice'

export interface QuizPresentation {
  question: MultipleChoiceQuestion | null
  selected: string | null
}
export type QuizHistory = ReadonlyMap<string, QuizPresentation>

export function rememberQuestion(history: QuizHistory, key: string, build: () => MultipleChoiceQuestion | null): QuizHistory {
  if (history.has(key)) return history
  return new Map(history).set(key, { question: build(), selected: null })
}

export function answerRememberedQuestion(history: QuizHistory, key: string, id: string): QuizHistory {
  const item = history.get(key)
  if (!item?.question || item.selected !== null) return history
  const selected = submitStudyChoice(item.question, null, id)
  return selected === null ? history : new Map(history).set(key, { ...item, selected })
}

export function quizHistoryScore(history: QuizHistory, keys?: readonly string[]) {
  let attempted = 0, correct = 0
  for (const key of keys ? new Set(keys) : history.keys()) {
    const item = history.get(key)
    if (!item?.question) continue
    const result = studyChoiceResult(item.question, item.selected)
    if (result !== null) attempted++
    if (result === 'correct') correct++
  }
  return { attempted, correct }
}

/** Unanswered includes every selected card with no submitted quiz response. */
export function unansweredStudyCount(ids: readonly string[], attempted: number): number {
  return Math.max(0, new Set(ids).size - attempted)
}

export function incorrectQuizIds(history: QuizHistory, ids: readonly string[], keyFor: (id: string) => string = id => id): string[] {
  return incorrectStudyIds(ids, id => {
    const item = history.get(keyFor(id))
    return item?.question ? studyChoiceResult(item.question, item.selected) : null
  })
}
