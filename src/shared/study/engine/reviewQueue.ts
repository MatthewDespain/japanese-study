import { shuffleStudyItems } from './queue'
import { reconcileStudySession } from './session'
import type { StudySession } from '../types/study'

/** Retain the active due card and remaining order; shuffle only newly eligible IDs. */
export function reconcileReviewQueue(session: StudySession, eligible: readonly string[], random: () => number): StudySession {
  const existing = new Set(session.queue)
  const unique = [...new Set(eligible)]
  const added = shuffleStudyItems(unique.filter(id => !existing.has(id)), random)
  const allowed = new Set(unique)
  const retained = session.queue.filter(id => allowed.has(id))
  return reconcileStudySession(session, [...retained, ...added], true)
}
