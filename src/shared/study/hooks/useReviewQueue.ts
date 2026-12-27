import { useMemo, useState } from 'react'
import { createStudyRandom } from '../engine/multipleChoice'
import { restoreReviewCard } from '../engine/reviewProgress'
import { reconcileReviewQueue } from '../engine/reviewQueue'
import { createStudySession, toggleStudyAnswer } from '../engine/session'

export function useReviewQueue(ids: readonly string[] | undefined) {
  const [seed] = useState(() => Math.random().toString(36))
  const [session, setSession] = useState(() => createStudySession([]))
  const { next, changed } = useMemo(() => {
    if (ids === undefined) return { next: session, changed: false }
    const next = reconcileReviewQueue(session, ids, createStudyRandom(seed + JSON.stringify(ids)))
    return { next, changed: next.queue.length !== session.queue.length || next.queue.some((id, i) => id !== session.queue[i]) }
  }, [session, ids, seed])
  if (changed) setSession(next)
  return { session: changed ? next : session, toggleAnswer: () => setSession(toggleStudyAnswer), conceal: () => setSession(value => value.revealed ? {...value,revealed:false} : value), restore: (id: string) => setSession(value => restoreReviewCard(value, id)) }
}
