/** Derived text only. Weak keys allow deleted/replaced entries to be collected. */
export function createSearchIndex<Entry extends object>(
  fields: (entry: Entry) => readonly string[],
  prepare: (fields: readonly string[]) => string
): (entry: Entry) => string {
  const cache = new WeakMap<Entry, { fields: readonly string[]; text: string }>()
  return entry => {
    const current = fields(entry)
    const previous = cache.get(entry)
    if (previous && current.length === previous.fields.length &&
      current.every((value, index) => value === previous.fields[index])) return previous.text
    const text = prepare(current)
    cache.set(entry, { fields: [...current], text })
    return text
  }
}
