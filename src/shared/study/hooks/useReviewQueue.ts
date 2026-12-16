import { useState } from 'react'
import { createStudyRandom } from '../engine/multipleChoice'
import { restoreReviewCard } from '../engine/reviewProgress'
import { reconcileReviewQueue } from '../engine/reviewQueue'
import { createStudySession, toggleStudyAnswer } from '../engine/session'

export function useReviewQueue(ids: readonly string[]) {
  const [seed] = useState(() => Math.random().toString(36))
  const [session, setSession] = useState(() => createStudySession([]))
  const next = reconcileReviewQueue(session, ids, createStudyRandom(seed + JSON.stringify(ids)))
  const changed = next.queue.length !== session.queue.length || next.queue.some((id, i) => id !== session.queue[i])
  if (changed) setSession(next)
  return { session: changed ? next : session, toggleAnswer: () => setSession(toggleStudyAnswer), restore: (id: string) => setSession(value => restoreReviewCard(value, id)) }
}
