import type { StudySession } from '../types/study'
import { reconcileStudyQueue, shuffleUnseenCards } from './queue'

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

/** The active slot participates even if it was previously studied; only other
 * explicitly studied/traversed cards are fixed. A displayed prompt alone is
 * not a completed encounter (including prompts exposed by previous shuffles). */
export function canShuffleActiveStudySession(session: StudySession, studied: ReadonlySet<string>): boolean {
  return session.currentId !== null && session.queue.includes(session.currentId)
    && session.queue.some(id => id !== session.currentId && !studied.has(id))
}

// Keep earlier studied cards fixed, but include the active slot in the shuffle.
export function shuffleActiveStudySession(session: StudySession, seen: ReadonlySet<string>, random: () => number = Math.random): StudySession {
  if (session.currentId === null || !canShuffleActiveStudySession(session, seen)) return session
  const fixed = new Set(seen)
  fixed.delete(session.currentId)
  const index = session.queue.indexOf(session.currentId)
  let queue = shuffleUnseenCards(session.queue, fixed, random)
  // Guarantee a different active card even if the random permutation leaves it in place.
  if (queue[index] === session.currentId) {
    const alternatives = queue.map((id, i) => !fixed.has(id) && i !== index ? i : -1).filter(i => i >= 0)
    const other = alternatives[Math.floor(random() * alternatives.length)]
    queue = [...queue]
    ;[queue[index], queue[other]] = [queue[other], queue[index]]
  }
  return { queue, currentId: queue[index], revealed: false }
}

interface ShuffleRound {
  session: StudySession
  studied: ReadonlySet<string>
  finished: boolean
  shuffled: boolean
  motion: number
  direction: -1 | 1
  shuffleCount: number
}

/** Shuffle is a presentation action only; don't consume the newly displayed
 * card or alter completion/quiz history. */
export function shufflePracticeRound<T extends ShuffleRound>(state: T, random: () => number = Math.random): T {
  if (state.finished) return state
  const session = shuffleActiveStudySession(state.session, state.studied, random)
  if (session === state.session) return state
  return { ...state, session, shuffled: true, motion: state.motion + 1, direction: 1, shuffleCount: state.shuffleCount + 1 }
}
