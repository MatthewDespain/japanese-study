/** Cache deterministic preparation by object identity and relevant field values. */
export function createPreparedEntry<Entry extends object, Value>(
  fields: (entry: Entry) => readonly string[],
  prepare: (fields: readonly string[]) => Value
): (entry: Entry) => Value {
  const cache = new WeakMap<Entry, { fields: readonly string[]; value: Value }>()
  return entry => {
    const current = fields(entry)
    const previous = cache.get(entry)
    if (previous && current.length === previous.fields.length && current.every((field, i) => field === previous.fields[i])) return previous.value
    const value = prepare(current)
    cache.set(entry, { fields: [...current], value })
    return value
  }
}
