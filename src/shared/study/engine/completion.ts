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

export function countStudiedTerms(seen: ReadonlySet<string>, queue: readonly string[], entryId: (id: string) => string): number {
  const seenEntries = new Set([...seen].map(entryId))
  return new Set(queue.map(entryId).filter(id => seenEntries.has(id))).size
}

/** Distinct card IDs visited during this session, including both recall directions. */
export function countStudiedCards(seen: ReadonlySet<string>): number {
  return seen.size
}
