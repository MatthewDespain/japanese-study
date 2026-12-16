import type { StudySession } from '../types/study'

/** Remap recall variants by entry, preserving the existing entry order and active term. */
export function remapStudyDirections(session: StudySession, eligible: readonly string[], entryId: (id: string) => string): StudySession {
  const groups = new Map<string, string[]>()
  for (const id of new Set(eligible)) {
    const key = entryId(id)
    const group = groups.get(key) ?? []
    group.push(id)
    groups.set(key, group)
  }
  const queue: string[] = []
  for (const id of session.queue) {
    const key = entryId(id)
    const group = groups.get(key)
    if (group) { queue.push(...group); groups.delete(key) }
  }
  for (const group of groups.values()) queue.push(...group)
  const active = session.currentId
  const currentId = active !== null && queue.includes(active) ? active
    : (active !== null ? queue.find(id => entryId(id) === entryId(active)) : undefined)
      ?? queue[Math.min(Math.max(0, session.queue.indexOf(active ?? '')), queue.length - 1)] ?? null
  return { queue, currentId, revealed: active === currentId && session.revealed }
}

export function isLastStudyCard(session: StudySession): boolean {
  return session.currentId !== null && session.queue.at(-1) === session.currentId
}

/** Displaying a card is not a completed study encounter. Record explicit study actions only. */
export function recordStudiedCard(studied: ReadonlySet<string>, currentId: string | null): ReadonlySet<string> {
  return currentId === null || studied.has(currentId) ? studied : new Set([...studied, currentId])
}

/** Count traversed cards and explicitly revealed cards within the current selection. */
export function getStudyCompletionCounts(studied: ReadonlySet<string>, queue: readonly string[], completed: ReadonlySet<string>) {
  const cards = new Set(queue.filter(id => studied.has(id)))
  return { terms: [...cards].filter(id => completed.has(id)).length, cards: cards.size }
}

/** Returning from completion should enter from the previous-card side. */
export function resumeStudyCompletion<T extends { finished: boolean; motion: number; direction: -1 | 1 }>(state: T): T {
  return state.finished ? { ...state, finished: false, motion: state.motion + 1, direction: -1 } : state
}
