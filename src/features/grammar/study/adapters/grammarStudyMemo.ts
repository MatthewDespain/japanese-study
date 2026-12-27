import { memoizeStudyCalculation } from '../../../../shared/study/engine/memoizedCalculation'
import { GRAMMAR_RECALL_DIRECTIONS } from '../../storage/grammarRecords'
import type { GrammarRecallDirection } from '../../storage/grammarRecords'
import { buildGrammarPracticePool, getGrammarSelectedEntryIds } from './grammarStudyPool'
import type { GrammarStudySource } from './grammarStudyPool'
import { buildGrammarStudyLocations } from './grammarStudyLocation'

/** One cache per mounted controller. Immutable snapshot arrays/maps are keys.
 * Separate membership, lookup, pool and path caches so card navigation,
 * modifier keys and unrelated presentation settings don't redo collection work. */
export function createGrammarStudyMemo() {
  const selected = memoizeStudyCalculation(getGrammarSelectedEntryIds)
  const entries = memoizeStudyCalculation((rows: GrammarStudySource['entries']) =>
    new Map(rows.map(entry => [entry.id, entry])))
  const cardEntries = memoizeStudyCalculation((rows: GrammarStudySource['cards']) =>
    new Map(rows.map(card => [card.id, card.entryId])))
  const pool = memoizeStudyCalculation((
    rows: GrammarStudySource['entries'],
    cards: GrammarStudySource['cards'],
    selectedIds: ReadonlySet<string>,
    directionKey: string,
    byEntryId: ReturnType<typeof entries>,
    entryIdsByCard: ReturnType<typeof cardEntries>,
  ) => buildGrammarPracticePool(
    { entries: rows, cards },
    selectedIds,
    GRAMMAR_RECALL_DIRECTIONS.filter(direction => directionKey.split(',').includes(direction)),
    byEntryId, entryIdsByCard,
  ))
  const locations = memoizeStudyCalculation(buildGrammarStudyLocations)
  return {
    practice(source: GrammarStudySource, selectedFolderIds: readonly string[], directions: readonly GrammarRecallDirection[]) {
      const selectedIds = selected(source.entries, source.nodes, source.effectiveFolderIds, selectedFolderIds)
      const directionKey = GRAMMAR_RECALL_DIRECTIONS.filter(direction => directions.includes(direction)).join(',')
      return pool(source.entries, source.cards, selectedIds, directionKey, entries(source.entries), cardEntries(source.cards))
    },
    locations,
  }
}
