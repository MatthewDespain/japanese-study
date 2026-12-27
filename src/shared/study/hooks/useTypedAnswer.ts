import { useState } from 'react'
import { changeTypedAnswer, emptyTypedResponse, submitTypedAnswer, typedAnswerScore, incorrectTypedIds } from '../engine/typedAnswer'
import type { TypedAnswerMatcher, TypedHistory } from '../engine/typedAnswer'

export function useTypedAnswer(id: string | null, epoch: string, ids: readonly string[], accepted: readonly string[], matches?: TypedAnswerMatcher) {
  const [state, setState] = useState<{ epoch: string; history: TypedHistory }>(() => ({ epoch, history: new Map() }))
  const history = state.epoch === epoch ? state.history : new Map<string, typeof emptyTypedResponse>()
  if (state.epoch !== epoch) setState({ epoch, history })
  return {
    response: (id && history.get(id)) || emptyTypedResponse,
    ...typedAnswerScore(history, ids),
    incorrectIds: incorrectTypedIds(history, ids),
    change: (text: string) => { if (id) setState(old => old.epoch === epoch ? { ...old, history: changeTypedAnswer(old.history, id, text) } : old) },
    submit: () => { if (id) setState(old => old.epoch === epoch ? { ...old, history: submitTypedAnswer(old.history, id, accepted, matches) } : old) },
  }
}
