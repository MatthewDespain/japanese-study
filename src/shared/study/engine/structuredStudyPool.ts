import { isCardFlagged } from '../metadata/cardMetadata'
import type { CardMetadata } from '../metadata/cardMetadata'
import type { FolderNode } from '../../folders/types'
import { getEligibleCards } from './eligibility'
import { memoizeStudyCalculation } from './memoizedCalculation'
import { buildStudyLocations } from './studyLocations'
import type { StudyAdapter } from '../types/study'

type OrderedEntry = { readonly id: string; readonly position: number }
type OrderedCard = OrderedEntry & CardMetadata & { readonly entryId: string }

/** The read-only projection of a validated structured repository snapshot. */
export interface StructuredStudySource<E, C> {
  readonly entries: readonly E[]
  readonly cards: readonly C[]
  readonly nodes: readonly FolderNode[]
  readonly effectiveFolderIds: ReadonlyMap<string, readonly string[]>
}
export interface StructuredPracticePool<E, C> {
  readonly cards: readonly C[]
  readonly orderedIds: readonly string[]
  readonly byId: ReadonlyMap<string, C>
  /** Entire library, including distractors and inactive directions. */
  readonly entriesById: ReadonlyMap<string, E>
  readonly cardEntries: ReadonlyMap<string, string>
  readonly selectedEntryIds: ReadonlySet<string>
}

/** The UI already resolves descendants; re-expanding would undo partial deselection. */
export function getStructuredSelectedEntryIds<E extends OrderedEntry>(
  entries: readonly E[],
  nodes: readonly FolderNode[],
  effectiveFolderIds: ReadonlyMap<string, readonly string[]>,
  selectedFolderIds: readonly string[],
): ReadonlySet<string> {
  const valid = new Set(nodes.map(node => node.id))
  const selected = new Set(selectedFolderIds.filter(id => valid.has(id)))
  return new Set(entries.filter(entry => effectiveFolderIds.get(entry.id)?.some(id => selected.has(id))).map(entry => entry.id))
}

/** Grammar and Kanji use the same ordered-record projection. Bound adapters
 * keep recall directions feature-specific. No scheduling, storage or reference I/O. */
export function createStructuredStudyPool<E extends OrderedEntry, C extends OrderedCard, D extends string>(
  adapter: StudyAdapter<E, C, D>, supportedDirections: readonly D[],
) {
  type Source = StructuredStudySource<E, C>
  function buildPracticePool(
    source: Pick<Source, 'entries' | 'cards'>,
    selectedEntryIds: ReadonlySet<string>,
    directions: readonly D[],
    entriesById: ReadonlyMap<string, E> = new Map(source.entries.map(entry => [entry.id, entry])),
    cardEntries: ReadonlyMap<string, string> = new Map(source.cards.map(card => [card.id, card.entryId])),
    flaggedOnly = false,
  ): StructuredPracticePool<E, C> {
    const cards = getEligibleCards({
      entries: source.entries, cards: flaggedOnly ? source.cards.filter(isCardFlagged) : source.cards, selectedEntryIds,
      directions: supportedDirections.filter(direction => directions.includes(direction)),
      mode: 'practice', now: 0, adapter,
    }).sort((a, b) =>
      entriesById.get(a.entryId)!.position - entriesById.get(b.entryId)!.position ||
      a.position - b.position,
    )
    return {
      cards,
      orderedIds: cards.map(card => card.id),
      byId: new Map(cards.map(card => [card.id, card])),
      entriesById,
      cardEntries,
      selectedEntryIds,
    }
  }
  function getPracticePool(source: Source, selectedFolderIds: readonly string[], directions: readonly D[], flaggedOnly = false) {
    return buildPracticePool(source,
      getStructuredSelectedEntryIds(source.entries, source.nodes, source.effectiveFolderIds, selectedFolderIds), directions, undefined, undefined, flaggedOnly)
  }

  /** Independent, single-result caches keyed by immutable snapshot identities.
   * Navigation and modifier keys do not invalidate membership, lookup or path work. */
  function createMemo() {
    const selected = memoizeStudyCalculation(getStructuredSelectedEntryIds<E>)
    const entries = memoizeStudyCalculation((rows: Source['entries']) => new Map(rows.map(entry => [entry.id, entry])))
    const cardEntries = memoizeStudyCalculation((rows: Source['cards']) => new Map(rows.map(card => [card.id, card.entryId])))
    const pool = memoizeStudyCalculation((
      rows: Source['entries'], cards: Source['cards'], selectedIds: ReadonlySet<string>,
      directionKey: string, byEntryId: ReturnType<typeof entries>, entryIdsByCard: ReturnType<typeof cardEntries>, flaggedOnly: boolean,
    ) => {
      // JSON encoding avoids assumptions about future recall direction names.
      const directions: unknown[] = JSON.parse(directionKey)
      return buildPracticePool({ entries: rows, cards }, selectedIds,
        supportedDirections.filter(direction => directions.includes(direction)), byEntryId, entryIdsByCard, flaggedOnly)
    })
    const locations = memoizeStudyCalculation(buildStudyLocations)
    return {
      practice(source: Source, selectedFolderIds: readonly string[], directions: readonly D[], flaggedOnly = false) {
        const selectedIds = selected(source.entries, source.nodes, source.effectiveFolderIds, selectedFolderIds)
        const directionKey = JSON.stringify(supportedDirections.filter(direction => directions.includes(direction)))
        return pool(source.entries, source.cards, selectedIds, directionKey, entries(source.entries), cardEntries(source.cards), flaggedOnly)
      },
      locations,
    }
  }
  return { buildPracticePool, getPracticePool, createMemo }
}
