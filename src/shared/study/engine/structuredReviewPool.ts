import { countFolderItems } from '../../folders/folderItemCounts'
import { isCardSuspended, isCardFlagged } from '../metadata/cardMetadata'
import { forecastReviewSnapshot } from './reviewCompletion'
import { getStructuredSelectedEntryIds } from './structuredStudyPool'
import type { StructuredStudySource } from './structuredStudyPool'
import type { EntryRecord } from '../../storage/repository/contracts'
import type { Sm2CardRecord } from '../../storage/repository/sm2Records'
import { createStructuredSm2Review } from '../review/structuredSm2Review'
import type { Sm2ReviewDay } from '../review/structuredSm2Review'

/** Folder-scoped review projection and deadline cache shared by native SM-2 modules. */
export function createStructuredReviewPool<E extends EntryRecord, C extends Sm2CardRecord>(directions: readonly C['direction'][], label: string) {
  type Source = StructuredStudySource<E, C>
  const review = createStructuredSm2Review<C>(label)
  /** Read-only review projection. Selection is the already-resolved shared
   * folder selection (do not expand parents again). Both recall directions
   * are always available; order is assigned by the shared Review queue. */
  function getReviewPool(source: Source, selectedFolderIds: readonly string[], context: Sm2ReviewDay, now: number, flaggedOnly = false) {
    const usage = review.reviewUsage(context, now)
    const selectedEntryIds = getStructuredSelectedEntryIds(source.entries, source.nodes, source.effectiveFolderIds, selectedFolderIds)
    const entriesById = new Map(source.entries.map(entry => [entry.id, entry]))
    const seen = new Set<string>()
    const all = source.cards.filter(card => {
      if (seen.has(card.id) || !entriesById.has(card.entryId) || !directions.includes(card.direction) || isCardSuspended(card)) return false
      seen.add(card.id)
      return true
    })
    let nextDue = Infinity
    const eligible = all.filter(card => {
      if (card.dueAt > now) nextDue = Math.min(nextDue, card.dueAt)
      return review.isReviewEligible(card, now, usage, context.limits)
    })
    // The page-level due statistic stays collection-wide, while the folder
    // badges, queue, and forecast all describe the active flagged filter.
    const selected = all.filter(card => selectedEntryIds.has(card.entryId) && (!flaggedOnly || isCardFlagged(card)))
    const eligibleForFilter = flaggedOnly ? eligible.filter(isCardFlagged) : eligible
    const cards = eligibleForFilter.filter(card => selectedEntryIds.has(card.entryId))
    const forecast = forecastReviewSnapshot(selected.map(card => ({ id: card.id, dueAt: card.dueAt, stage: card.scheduling.stage })), now, usage, context.limits)
    return {
      cards, ids: cards.map(card => card.id), byId: new Map(cards.map(card => [card.id, card])),
      entriesById, eligibleCount: eligible.length,
      counts: countFolderItems(source.nodes, eligibleForFilter, card => card.id, card => source.effectiveFolderIds.get(card.entryId) ?? []),
      forecast: forecast.value, nextAt: Math.min(forecast.nextAt, nextDue),
    }
  }

  /** Reuse the immutable projection until a source/selection/day or time boundary
   * changes. Clock rollback invalidates the previous projection as well. */
  function createReviewPoolCache() {
    let cached: { source: Source; selection: readonly string[]; day: Sm2ReviewDay; flaggedOnly: boolean; at: number; pool: ReturnType<typeof getReviewPool> } | undefined
    return (source: Source, selection: readonly string[], day: Sm2ReviewDay, now: number, flaggedOnly = false) => {
      if (cached && cached.source === source && cached.selection === selection && cached.day === day && cached.flaggedOnly === flaggedOnly &&
          now >= cached.at && now < cached.pool.nextAt) return cached.pool
      const pool = getReviewPool(source, selection, day, now, flaggedOnly)
      cached = { source, selection, day, flaggedOnly, at: now, pool }
      return pool
    }
  }
  return { getReviewPool, createReviewPoolCache }
}
