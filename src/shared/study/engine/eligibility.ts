import type { StudyAdapter, StudyMode, StudySettings } from '../types/study'

export function effectiveStudySettings<D extends string>(mode: StudyMode, settings: StudySettings<D>): StudySettings<D> {
  return mode === 'review' ? { ...settings, format: 'flashcards', shuffle: true } : { ...settings }
}

// Folder membership is resolved by the feature, including academic and custom assignments.
export function getEligibleCards<E, C, D extends string>(options: {
  entries: readonly E[]
  cards: readonly C[]
  selectedEntryIds: ReadonlySet<string>
  directions: readonly D[]
  mode: StudyMode
  now: number
  adapter: StudyAdapter<E, C, D>
}): C[] {
  const { entries, cards, selectedEntryIds, directions, mode, now, adapter } = options
  const entryIds = new Set(entries.map(adapter.getEntryId))
  const allowedDirections = new Set(directions)
  const seen = new Set<string>()
  return cards.filter(card => {
    const id = adapter.getCardId(card)
    const entryId = adapter.getCardEntryId(card)
    if (seen.has(id) || !entryIds.has(entryId) || !selectedEntryIds.has(entryId) ||
        !allowedDirections.has(adapter.getDirection(card))) return false
    const dueAt = adapter.getDueAt(card)
    if (mode === 'review' && (adapter.isSuspended?.(card) || !Number.isFinite(dueAt) || dueAt > now)) return false
    seen.add(id)
    return true
  })
}
