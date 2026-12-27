import type { FolderNode } from '../../../../shared/folders/types'
import { getEligibleCards } from '../../../../shared/study/engine/eligibility'
import type { GrammarCardRecord, GrammarEntryRecord, GrammarRecallDirection } from '../../storage/grammarRecords'
import { grammarStudyAdapter } from './grammarStudyAdapter'

/** A read-only structural subset of the verified Grammar repository snapshot.
 * No dependency on the Library hook, scheduling service or browser storage. */
export interface GrammarStudySource {
  readonly entries: readonly GrammarEntryRecord[]
  readonly cards: readonly GrammarCardRecord[]
  readonly nodes: readonly FolderNode[]
  readonly effectiveFolderIds: ReadonlyMap<string, readonly string[]>
}

export interface GrammarPracticePool {
  readonly cards: readonly GrammarCardRecord[]
  readonly orderedIds: readonly string[]
  /** Selected cards only. */
  readonly byId: ReadonlyMap<string, GrammarCardRecord>
  /** All library entries, including future MCQ distractors. */
  readonly entriesById: ReadonlyMap<string, GrammarEntryRecord>
  /** All library card-to-entry mappings, including inactive directions. */
  readonly cardEntries: ReadonlyMap<string, string>
  readonly selectedEntryIds: ReadonlySet<string>
}

/** selectedFolderIds is the resolved shared UI selection, not a list of roots
 * to expand again. Re-expanding parents would undo partial child deselection. */
export function getGrammarSelectedEntryIds(
  entries: readonly GrammarEntryRecord[],
  nodes: readonly FolderNode[],
  effectiveFolderIds: GrammarStudySource['effectiveFolderIds'],
  selectedFolderIds: readonly string[],
): ReadonlySet<string> {
  const valid = new Set(nodes.map(node => node.id))
  const selected = new Set(selectedFolderIds.filter(id => valid.has(id)))
  return new Set(entries.filter(entry => effectiveFolderIds.get(entry.id)?.some(id => selected.has(id))).map(entry => entry.id))
}

export function buildGrammarPracticePool(
  source: Pick<GrammarStudySource, 'entries' | 'cards'>,
  selectedEntryIds: ReadonlySet<string>,
  directions: readonly GrammarRecallDirection[],
  entriesById: ReadonlyMap<string, GrammarEntryRecord> = new Map(source.entries.map(entry => [entry.id, entry])),
  cardEntries: ReadonlyMap<string, string> = new Map(source.cards.map(card => [card.id, card.entryId])),
): GrammarPracticePool {
  const cards = getEligibleCards({
    entries: source.entries, cards: source.cards, selectedEntryIds, directions,
    mode: 'practice', now: 0, adapter: grammarStudyAdapter,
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

export function getGrammarPracticePool(
  source: GrammarStudySource,
  selectedFolderIds: readonly string[],
  directions: readonly GrammarRecallDirection[],
): GrammarPracticePool {
  return buildGrammarPracticePool(source,
    getGrammarSelectedEntryIds(source.entries, source.nodes, source.effectiveFolderIds, selectedFolderIds),
    directions,
  )
}
