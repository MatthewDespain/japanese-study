import { compareLibraryFolders } from '../../../../shared/library/folderTags'
import type { OrderedLibraryFolderTag } from '../../../../shared/library/folderTags'
import { compareOptionalNumber } from '../../../../shared/study/metadata/cardSortSummary'
import type { CardSortSummary } from '../../../../shared/study/metadata/cardSortSummary'
import { createLocaleComparator, createSortKey } from '../../../../shared/library/sortKeys'
import { createSearchIndex } from '../../../../shared/library/searchIndex'
import { getInlineFuriganaPlainText, getInlineFuriganaReading } from '../../../../shared/japanese/inlineFurigana'
import { getRomaji, normalizeSearch } from '../../../../shared/japanese/furigana'
import type { GrammarEntry } from '../../types/grammar'
import type { JLPTLevel } from '../../types/grammar'
import { JLPT_LEVELS } from '../../data/jlptLevels'
import { FORMATION_CATEGORIES } from '../../data/formationCategories'
import type { GrammarFormation } from '../../types/grammar'
import { filterLibraryEntries } from '../../../../shared/library/view'
import type { LibrarySort } from '../../../../shared/library/view'

export function formationLabel(row: GrammarFormation) {
  return row.category === 'custom' ? row.customCategory || 'Custom' : FORMATION_CATEGORIES.find(c => c.id === row.category)!.label
}
const searchText = createSearchIndex<GrammarEntry>(
  e => [e.grammar, e.meaning, ...e.formations.flatMap(f => [formationLabel(f), f.rule])],
  fields => normalizeSearch(fields.map(v => {
    const reading = getInlineFuriganaReading(v)
    return [getInlineFuriganaPlainText(v), reading, getRomaji(reading)].join(' ')
  }).join(' '))
)
export type GrammarSortField = 'grammar' | 'meaning' | 'formation' | 'jlpt' | 'createdAt' | 'position' | 'nextReview' | 'interval' | 'folders'
const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' })
const plain = getInlineFuriganaPlainText
const readingKey = createSortKey((e: GrammarEntry) => e.grammar, getInlineFuriganaReading)
const spellingKey = createSortKey((e: GrammarEntry) => e.grammar, plain)
const meaningKey = createSortKey((e: GrammarEntry) => e.meaning, plain)
const compareReading = createLocaleComparator('ja', { numeric: true, sensitivity: 'base' })
const compareSpelling = createLocaleComparator('ja', { numeric: true })
const compareMeaning = createLocaleComparator('en', { numeric: true, sensitivity: 'base' })

export function compareGrammar(a: GrammarEntry, b: GrammarEntry, field: GrammarSortField) {
  switch (field) {
    case 'grammar': return compareReading(readingKey(a), readingKey(b)) || compareSpelling(spellingKey(a), spellingKey(b))
    case 'meaning': return compareMeaning(meaningKey(a), meaningKey(b))
    case 'formation': return collator.compare(plain(a.formations.map(f => f.rule).join(' ')), plain(b.formations.map(f => f.rule).join(' ')))
    case 'jlpt': return (a.jlpt ? JLPT_LEVELS.indexOf(a.jlpt) : 5) - (b.jlpt ? JLPT_LEVELS.indexOf(b.jlpt) : 5)
    case 'createdAt': return a.createdAt - b.createdAt
    case 'position': case 'folders': case 'nextReview': case 'interval': return 0
  }
}

export function getGrammarLibraryEntries<E extends GrammarEntry>(entries: readonly E[], folders: ReadonlyMap<string, readonly string[]>, selectedIds: readonly string[], query: string, levels: readonly (JLPTLevel | 'unspecified')[], sort: LibrarySort<GrammarSortField>, options: {
  flaggedOnly?: boolean
  summaries?: ReadonlyMap<string, CardSortSummary>
  folderTags?: ReadonlyMap<string, readonly OrderedLibraryFolderTag[]>
} = {}): E[] {
  const selected = new Set(selectedIds), levelSet = new Set(levels), q = normalizeSearch(query)
  const filtered = filterLibraryEntries(entries, q, (e, text) => searchText(e).includes(text), e =>
    !!folders.get(e.id)?.some(id => selected.has(id)) && (!levelSet.size || levelSet.has(e.jlpt ?? 'unspecified')) && (!options.flaggedOnly || !!options.summaries?.get(e.id)?.flagged))
  if (sort.field === 'position') return sort.direction === 'asc' ? filtered : filtered.reverse()
  return filtered.sort((a,b) => {
    if (sort.field === 'nextReview' || sort.field === 'interval') {
      return compareOptionalNumber(options.summaries?.get(a.id)?.[sort.field], options.summaries?.get(b.id)?.[sort.field], sort.direction)
    }
    if (sort.field === 'folders') {
      return compareLibraryFolders(options.folderTags?.get(a.id) ?? [], options.folderTags?.get(b.id) ?? []) * (sort.direction === 'asc' ? 1 : -1)
    }
    // Unspecified JLPT stays last in either ordering.
    if (sort.field === 'jlpt' && !!a.jlpt !== !!b.jlpt) return a.jlpt ? -1 : 1
    return compareGrammar(a,b,sort.field) * (sort.direction === 'asc' ? 1 : -1)
  })
}
