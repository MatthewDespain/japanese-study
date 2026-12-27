import { countFolderItems } from '../../../../shared/folders/folderItemCounts'
import { isCardSuspended } from '../../../../shared/study/metadata/cardMetadata'
import { forecastReviewSnapshot } from '../../../../shared/study/engine/reviewCompletion'
import { GRAMMAR_RECALL_DIRECTIONS } from '../../storage/grammarRecords'
import { getGrammarSelectedEntryIds } from './grammarStudyPool'
import type { GrammarStudySource } from './grammarStudyPool'
import { grammarReviewUsage, isGrammarReviewEligible } from '../review/grammarReview'
import type { GrammarReviewDay } from '../review/grammarReview'

/** Read-only review projection. Selection is the already-resolved shared
 * folder selection (do not expand parents again). Both recall directions
 * are always available; order is assigned by the shared Review queue. */
export function getGrammarReviewPool(source: GrammarStudySource, selectedFolderIds: readonly string[], context: GrammarReviewDay, now: number) {
  const usage = grammarReviewUsage(context, now)
  const selectedEntryIds = getGrammarSelectedEntryIds(source.entries, source.nodes, source.effectiveFolderIds, selectedFolderIds)
  const entriesById = new Map(source.entries.map(entry => [entry.id, entry]))
  const seen = new Set<string>()
  const all = source.cards.filter(card => {
    if (seen.has(card.id) || !entriesById.has(card.entryId) || !GRAMMAR_RECALL_DIRECTIONS.includes(card.direction) || isCardSuspended(card)) return false
    seen.add(card.id)
    return true
  })
  let nextDue = Infinity
  const eligible = all.filter(card => {
    if (card.dueAt > now) nextDue = Math.min(nextDue, card.dueAt)
    return isGrammarReviewEligible(card, now, usage, context.limits)
  })
  const selected = all.filter(card => selectedEntryIds.has(card.entryId))
  const cards = eligible.filter(card => selectedEntryIds.has(card.entryId))
  const forecast = forecastReviewSnapshot(selected.map(card => ({ id: card.id, dueAt: card.dueAt, stage: card.scheduling.stage })), now, usage, context.limits)
  return {
    cards, ids: cards.map(card => card.id), byId: new Map(cards.map(card => [card.id, card])),
    entriesById, eligibleCount: eligible.length,
    counts: countFolderItems(source.nodes, eligible, card => card.id, card => source.effectiveFolderIds.get(card.entryId) ?? []),
    forecast: forecast.value, nextAt: Math.min(forecast.nextAt, nextDue),
  }
}

/** Reuse the immutable projection until a source/selection/day or time boundary
 * changes. Clock rollback invalidates the previous projection as well. */
export function createGrammarReviewPoolCache() {
  let cached: { source: GrammarStudySource; selection: readonly string[]; day: GrammarReviewDay; at: number; pool: ReturnType<typeof getGrammarReviewPool> } | undefined
  return (source: GrammarStudySource, selection: readonly string[], day: GrammarReviewDay, now: number) => {
    if (cached && cached.source === source && cached.selection === selection && cached.day === day &&
        now >= cached.at && now < cached.pool.nextAt) return cached.pool
    const pool = getGrammarReviewPool(source, selection, day, now)
    cached = { source, selection, day, at: now, pool }
    return pool
  }
}
