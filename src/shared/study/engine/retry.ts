import { createStudySession } from './session'
import type { StudySession } from '../types/study'

/** Retry scopes contain card IDs, not entry IDs; sibling directions remain independent. */
export function incorrectStudyIds(ids: readonly string[], result: (id: string) => 'correct' | 'incorrect' | null | undefined): string[] {
  return [...new Set(ids)].filter(id => result(id) === 'incorrect')
}

/** Keep the previous round's order, intersecting with currently selected cards. */
export function retryStudyPool(ids: readonly string[], retryIds: readonly string[] | null): string[] {
  const available = new Set(ids)
  return retryIds === null ? [...available] : [...new Set(retryIds)].filter(id => available.has(id))
}

interface RoundState {
  session: StudySession
  finished: boolean
  studied: ReadonlySet<string>
  completed: ReadonlySet<string>
  seen: Set<string>
  restartCount: number
  motion: number
  direction: -1 | 1
  retryIds: readonly string[] | null
  retryRound: number
}

function freshRound<T extends RoundState>(state: T, session: StudySession): T {
  return { ...state, session, finished: false, studied: new Set<string>(), completed: new Set<string>(), restartCount: state.restartCount + 1, seen: new Set(session.currentId ? [session.currentId] : []), motion: state.motion + 1, direction: 1 }
}

/** Only completed rounds can start a retry; bump the history epoch for fresh responses. */
export function startStudyRetry<T extends RoundState>(state: T, missedIds: readonly string[]): T {
  if (!state.finished) return state
  const retryIds = retryStudyPool(state.session.queue, missedIds)
  if (!retryIds.length) return state
  return { ...freshRound(state, createStudySession(retryIds)), retryIds, retryRound: state.retryRound + 1 }
}

/** Restart a normal round in its existing order, or restore the full pool after a retry. */
export function restartStudyRound<T extends RoundState>(state: T, ids: readonly string[]): T {
  const full = state.retryIds !== null
  const session = createStudySession(full ? ids : state.session.queue)
  return { ...freshRound(state, session), retryIds: null, retryRound: 0, motion: full ? state.motion + 1 : state.motion, direction: full ? 1 : state.direction }
}
