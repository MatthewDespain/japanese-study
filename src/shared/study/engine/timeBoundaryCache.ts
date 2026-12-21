/** Cache only immutable input snapshots, within a half-open wall-clock interval.
 * A context key (e.g. local day and timezone) guards calendar-dependent results.
 * Failed computations are never cached. Values must be treated as read-only.
 */
export function createTimeBoundaryCache<Input extends object, Value>(
  compute: (input: Input, now: number) => { value: Value; nextAt: number },
  context: (now: number) => string
): (input: Input, now: number) => Value {
  const cache = new WeakMap<Input, { from: number; until: number; context: string; value: Value }>()
  return (input, now) => {
    const key = context(now)
    const previous = cache.get(input)
    if (previous && previous.context === key && now >= previous.from && now < previous.until) return previous.value
    const { value, nextAt } = compute(input, now)
    cache.set(input, { from: now, until: nextAt, context: key, value })
    return value
  }
}
