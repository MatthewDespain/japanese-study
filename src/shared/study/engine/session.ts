import type { StudySession } from '../types/study'
import { reconcileStudyQueue } from './queue'

export function createStudySession(ids: readonly string[]): StudySession {
  const queue = [...new Set(ids)]
  return { queue, currentId: queue[0] ?? null, revealed: false }
}

export function reconcileStudySession(session: StudySession, eligible: readonly string[], shuffle: boolean): StudySession {
  const queue = reconcileStudyQueue(session.queue, eligible, shuffle)
  if (session.currentId !== null && queue.includes(session.currentId)) return { ...session, queue }
  const allowed = new Set(queue)
  const oldIndex = session.currentId === null ? -1 : session.queue.indexOf(session.currentId)
  const next = session.queue.slice(oldIndex + 1).find(id => allowed.has(id)) ?? queue[0] ?? null
  return { queue, currentId: next, revealed: false }
}

// Navigation stops at either end. The caller can explicitly restart a session.
export function navigateStudySession(session: StudySession, delta: -1 | 1): StudySession {
  if (session.currentId === null) return session
  const index = session.queue.indexOf(session.currentId)
  const next = session.queue[index + delta]
  return next === undefined ? session : { ...session, currentId: next, revealed: false }
}

export function toggleStudyAnswer(session: StudySession): StudySession {
  return session.currentId === null ? session : { ...session, revealed: !session.revealed }
}
