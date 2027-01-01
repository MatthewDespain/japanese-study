import type { LibrarySort } from './view'

export interface LibraryPreferences<Field extends string, Category extends string> {
  query: string
  categories: Category[]
  sort: LibrarySort<Field>
}

/** UI preferences are not authoritative study data; ignore invalid or retired values. */
export function normalizeLibraryPreferences<F extends string, C extends string>(
  raw: unknown, fields: readonly F[], categories: readonly C[], defaultSort: LibrarySort<F>, normalizeCategory?: (value: unknown) => C | undefined
): LibraryPreferences<F,C> {
  const value = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const sort = value.sort && typeof value.sort === 'object' ? value.sort as Record<string, unknown> : {}
  const field = fields.find(f => f === sort.field)
  const chosen = Array.isArray(value.categories) ? (normalizeCategory ? value.categories.map(normalizeCategory) : value.categories) : []
  return {
    query: typeof value.query === 'string' ? value.query : '',
    categories: categories.filter(c => chosen.includes(c)),
    sort: field && (sort.direction === 'asc' || sort.direction === 'desc') ? {field, direction:sort.direction} : {...defaultSort}
  }
}

/** Retain preference changes in this browser session even if localStorage is blocked. */
export function createLibraryPreferenceStore() {
  const cache = new Map<string, unknown>()
  return {
    read<T>(key: string, normalize: (raw:unknown)=>T, storage?: Pick<Storage,'getItem'>): T {
      if (cache.has(key)) return normalize(cache.get(key))
      try { return normalize(JSON.parse(storage?.getItem(key) ?? 'null')) }
      catch { return normalize(null) }
    },
    write<T>(key: string, value: T, storage?: Pick<Storage,'setItem'>) {
      cache.set(key,value)
      try { storage?.setItem(key,JSON.stringify(value)) } catch { /* Route navigation still uses the cache. */ }
    }
  }
}


/** Clear all narrowing filters and restore the default sort, including direction. */
export function clearedLibraryPreferences<F extends string,C extends string>(defaultSort:LibrarySort<F>):LibraryPreferences<F,C> {
  return {query:'',categories:[],sort:{...defaultSort}}
}
export function hasLibraryPreferences<F extends string,C extends string>(value:LibraryPreferences<F,C>,defaultSort:LibrarySort<F>):boolean {
  return Boolean(value.query||value.categories.length||value.sort.field!==defaultSort.field||value.sort.direction!==defaultSort.direction)
}
