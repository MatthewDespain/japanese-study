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
export type GrammarSortField = 'grammar' | 'meaning' | 'formation' | 'jlpt' | 'createdAt' | 'position'
const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' })
const plain = getInlineFuriganaPlainText
export function compareGrammar(a: GrammarEntry, b: GrammarEntry, field: GrammarSortField) {
  switch (field) {
    case 'grammar': return collator.compare(plain(a.grammar), plain(b.grammar))
    case 'meaning': return collator.compare(plain(a.meaning), plain(b.meaning))
    case 'formation': return collator.compare(plain(a.formations.map(f => f.rule).join(' ')), plain(b.formations.map(f => f.rule).join(' ')))
    case 'jlpt': return (a.jlpt ? JLPT_LEVELS.indexOf(a.jlpt) : 5) - (b.jlpt ? JLPT_LEVELS.indexOf(b.jlpt) : 5)
    case 'createdAt': return a.createdAt - b.createdAt
    case 'position': return 0
  }
}

export function getGrammarLibraryEntries<E extends GrammarEntry>(entries: readonly E[], folders: ReadonlyMap<string, readonly string[]>, selectedIds: readonly string[], query: string, levels: readonly (JLPTLevel | 'unspecified')[], sort: LibrarySort<GrammarSortField>): E[] {
  const selected = new Set(selectedIds), levelSet = new Set(levels), q = normalizeSearch(query)
  const filtered = filterLibraryEntries(entries, q, (e, text) => searchText(e).includes(text), e =>
    !!folders.get(e.id)?.some(id => selected.has(id)) && (!levelSet.size || levelSet.has(e.jlpt ?? 'unspecified')))
  if (sort.field === 'position') return sort.direction === 'asc' ? filtered : filtered.reverse()
  return filtered.sort((a,b) => {
    // Unspecified JLPT stays last in either ordering.
    if (sort.field === 'jlpt' && !!a.jlpt !== !!b.jlpt) return a.jlpt ? -1 : 1
    return compareGrammar(a,b,sort.field) * (sort.direction === 'asc' ? 1 : -1)
  })
}
