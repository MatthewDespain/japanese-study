import { useState } from 'react'
import { createStudySession, reconcileStudySession, navigateStudySession, toggleStudyAnswer, shuffleActiveStudySession } from '../engine/session'

import { isLastStudyCard, remapStudyDirections, recordStudiedCard, resumeStudyCompletion } from '../engine/completion'

export function useStudySession(ids: readonly string[], directionKey = '', entryId: (id: string) => string = id => id) {
  const [state, setState] = useState(() => {
    const session = createStudySession(ids)
    return { session, studied: new Set<string>() as ReadonlySet<string>, completed: new Set<string>() as ReadonlySet<string>, seen: new Set(session.currentId ? [session.currentId] : []), shuffled: false, motion: 0, direction: 1 as -1 | 1, shuffleCount: 0, restartCount: 0, directionKey, finished: false }
  })
  const directionChanged = state.directionKey !== directionKey
  const next = directionChanged ? remapStudyDirections(state.session, ids, entryId) : reconcileStudySession(state.session, ids, state.shuffled)
  const changed = directionChanged || next.queue.length !== state.session.queue.length || next.queue.some((id, i) => id !== state.session.queue[i])
  const current = changed ? { ...visit(state, next), directionKey, finished: false, motion: state.motion + (next.currentId !== state.session.currentId ? 1 : 0) } : state
  if (changed) setState(current)
  const { session } = current
  function navigate(delta: -1 | 1) {
    setState(value => {
      if (value.finished) return value
      if (delta === 1 && isLastStudyCard(value.session)) return { ...value, finished: true, studied: recordStudiedCard(value.studied, value.session.currentId) }
      const next = navigateStudySession(value.session, delta)
      return next === value.session ? value : { ...visit(value, next), studied: recordStudiedCard(value.studied, value.session.currentId), motion: value.motion + 1, direction: delta }
    })
  }
  function shuffle() {
    // Generate randomness in the event handler, not in a React state updater.
    if (current.finished) return
    const next = shuffleActiveStudySession(session, current.seen)
    if (next === session) return
    setState({ ...visit(current, next), shuffled: true, motion: current.motion + 1, direction: 1, shuffleCount: current.shuffleCount + 1 })
  }
  return {
    session,
    index: session.currentId === null ? -1 : session.queue.indexOf(session.currentId),
    previous: () => navigate(-1),
    next: () => navigate(1),
    toggleAnswer: () => setState(value => value.finished ? value : ({ ...value, session: toggleStudyAnswer(value.session), studied: recordStudiedCard(value.studied, value.session.currentId), completed: value.session.revealed ? value.completed : recordStudiedCard(value.completed, value.session.currentId) })),
    markStudied: () => setState(value => value.finished ? value : ({ ...value, studied: recordStudiedCard(value.studied, value.session.currentId) })),
    restart: () => setState(value => {
      const session = createStudySession(value.session.queue)
      return { ...value, session, finished: false, studied: new Set<string>(), completed: new Set<string>(), restartCount: value.restartCount + 1, seen: new Set(session.currentId ? [session.currentId] : []) }
    }),
    goBack: () => setState(resumeStudyCompletion),
    shuffle,
    motion: current.motion, direction: current.direction, shuffleCount: current.shuffleCount, restartCount: current.restartCount,
    finished: current.finished, seen: current.seen, studied: current.studied, completed: current.completed,
    canShuffle: !current.finished && session.currentId !== null && session.queue.some(id => !current.seen.has(id))
  }
}
function visit<T extends { session: ReturnType<typeof createStudySession>; seen: Set<string> }>(state: T, session: T['session']): T {
  const seen = new Set(state.seen)
  if (session.currentId !== null) seen.add(session.currentId)
  return { ...state, session, seen }
}
