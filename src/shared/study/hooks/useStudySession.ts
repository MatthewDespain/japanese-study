import { useState } from 'react'
import { createStudySession, reconcileStudySession, navigateStudySession, toggleStudyAnswer } from '../engine/session'

// Reconcile during render, so a removed card never appears for an extra frame.
// Only update state when the eligible queue actually changes.
export function useStudySession(ids: readonly string[], shuffle = false) {
  const [session, setSession] = useState(() => createStudySession(ids))
  const next = reconcileStudySession(session, ids, shuffle)
  const changed = next.queue.length !== session.queue.length || next.queue.some((id, i) => id !== session.queue[i])
  if (changed) setSession(next)
  const current = changed ? next : session
  return {
    session: current,
    index: current.currentId === null ? -1 : current.queue.indexOf(current.currentId),
    previous: () => setSession(value => navigateStudySession(value, -1)),
    next: () => setSession(value => navigateStudySession(value, 1)),
    toggleAnswer: () => setSession(toggleStudyAnswer),
    restart: () => setSession(value => createStudySession(value.queue))
  }
}
