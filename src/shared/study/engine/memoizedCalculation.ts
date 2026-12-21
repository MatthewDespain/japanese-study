/** A single successful calculation, keyed by immutable input identities.
 * Failed computations do not replace the previous successful result.
 * Returned values must be treated as read-only.
 */
export function memoizeStudyCalculation<Args extends readonly unknown[], Value>(calculate: (...args: Args) => Value): (...args: Args) => Value {
  let previous: { args: Args; value: Value } | undefined
  return (...args) => {
    if (previous && args.length === previous.args.length && args.every((arg, i) => Object.is(arg, previous?.args[i]))) return previous.value
    const value = calculate(...args)
    previous = { args, value }
    return value
  }
}
