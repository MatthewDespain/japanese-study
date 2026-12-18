import { useState } from 'react'
import { createStudyRandom } from '../engine/multipleChoice'
import type { MultipleChoiceQuestion } from '../engine/multipleChoice'
import { rememberQuestion, answerRememberedQuestion, quizHistoryScore, incorrectQuizIds } from '../engine/quizHistory'
import type { QuizHistory } from '../engine/quizHistory'

/** Cache each card's options and first response until an explicit restart. */
export function useMultipleChoice(key: string, restartCount: number | string, build: (random: () => number) => MultipleChoiceQuestion | null, scoreKeys?: readonly string[]) {
  const [seed] = useState(() => Math.random().toString(36))
  const [state, setState] = useState<{ restartCount: number | string; history: QuizHistory }>(() => ({ restartCount, history: new Map() }))
  const base = state.restartCount === restartCount ? state.history : new Map()
  const history = rememberQuestion(base, key, () => build(createStudyRandom(`${seed}:${restartCount}:${key}`)))
  if (history !== state.history || state.restartCount !== restartCount) setState({ restartCount, history })
  const presentation = history.get(key)!
  function choose(id: string) {
    setState(previous => previous.restartCount !== restartCount ? previous : ({ ...previous, history: answerRememberedQuestion(previous.history, key, id) }))
  }
  return { ...presentation, ...quizHistoryScore(history, scoreKeys), choose, incorrectIds: (ids: readonly string[], keyFor: (id: string) => string) => incorrectQuizIds(history, ids, keyFor) }
}
