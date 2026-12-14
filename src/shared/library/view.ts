export interface LibrarySort<Field extends string> {
  field: Field
  direction: 'asc' | 'desc'
}

export function nextLibrarySort<Field extends string>(
  sort: LibrarySort<Field>,
  field: Field
): LibrarySort<Field> {
  return { field, direction: sort.field === field && sort.direction === 'asc' ? 'desc' : 'asc' }
}

export function getLibraryAriaSort<Field extends string>(sort: LibrarySort<Field>, field: Field) {
  if (sort.field !== field) return 'none'
  return sort.direction === 'asc' ? 'ascending' : 'descending'
}

export function filterLibraryEntries<Entry>(
  entries: readonly Entry[],
  query: string,
  matches: (entry: Entry, query: string) => boolean,
  isIncluded: (entry: Entry) => boolean = () => true
): Entry[] {
  return entries.filter(entry => isIncluded(entry) && (!query || matches(entry, query)))
}

export function sortLibraryEntries<Entry>(
  entries: readonly Entry[],
  direction: LibrarySort<string>['direction'],
  compare: (first: Entry, second: Entry) => number
): Entry[] {
  const multiplier = direction === 'asc' ? 1 : -1
  return [...entries].sort((first, second) => multiplier * compare(first, second))
}
