/** Reuse the ICU comparator rather than constructing it for every comparison. */
export function createLocaleComparator(locale: string, options?: Intl.CollatorOptions) {
  return new Intl.Collator(locale, options).compare
}

/** Cache derived string keys, including empty keys, without retaining removed entries. */
export function createSortKey<Entry extends object>(source: (entry: Entry) => string, prepare: (value: string) => string) {
  const cache = new WeakMap<Entry, { source: string; key: string }>()
  return (entry: Entry): string => {
    const value = source(entry)
    const previous = cache.get(entry)
    if (previous?.source === value) return previous.key
    const key = prepare(value)
    cache.set(entry, { source: value, key })
    return key
  }
}
