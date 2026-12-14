import { useState } from 'react'
import { createStudySession, reconcileStudySession, navigateStudySession, toggleStudyAnswer, shuffleActiveStudySession } from '../engine/session'

export function useStudySession(ids: readonly string[]) {
  const [state, setState] = useState(() => {
    const session = createStudySession(ids)
    return { session, seen: new Set(session.currentId ? [session.currentId] : []), shuffled: false, motion: 0, direction: 1 as -1 | 1, shuffleCount: 0 }
  })
  const next = reconcileStudySession(state.session, ids, state.shuffled)
  const changed = next.queue.length !== state.session.queue.length || next.queue.some((id, i) => id !== state.session.queue[i])
  const current = changed ? visit(state, next) : state
  if (changed) setState(current)
  const { session } = current
  function navigate(delta: -1 | 1) {
    setState(value => {
      const next = navigateStudySession(value.session, delta)
      return next === value.session ? value : { ...visit(value, next), motion: value.motion + 1, direction: delta }
    })
  }
  function shuffle() {
    // Generate randomness in the event handler, not in a React state updater.
    const next = shuffleActiveStudySession(session, current.seen)
    if (next === session) return
    setState({ ...visit(current, next), shuffled: true, motion: current.motion + 1, direction: 1, shuffleCount: current.shuffleCount + 1 })
  }
  return {
    session,
    index: session.currentId === null ? -1 : session.queue.indexOf(session.currentId),
    previous: () => navigate(-1),
    next: () => navigate(1),
    toggleAnswer: () => setState(value => ({ ...value, session: toggleStudyAnswer(value.session) })),
    restart: () => setState(value => {
      const session = createStudySession(value.session.queue)
      return { ...value, session, seen: new Set(session.currentId ? [session.currentId] : []) }
    }),
    shuffle,
    motion: current.motion, direction: current.direction, shuffleCount: current.shuffleCount,
    canShuffle: session.currentId !== null && session.queue.some(id => !current.seen.has(id))
  }
}
function visit<T extends { session: ReturnType<typeof createStudySession>; seen: Set<string> }>(state: T, session: T['session']): T {
  const seen = new Set(state.seen)
  if (session.currentId !== null) seen.add(session.currentId)
  return { ...state, session, seen }
}
