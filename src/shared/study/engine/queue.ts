// Inject randomness for reproducible tests. Never mutate the input.
export function shuffleStudyItems<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function orderStudyCards<C>(cards: readonly C[], getId: (card: C) => string, options: {
  shuffle: boolean
  compare?: (a: C, b: C) => number
  random?: () => number
}): string[] {
  const ordered = options.shuffle ? shuffleStudyItems(cards, options.random) : [...cards].sort(options.compare ?? (() => 0))
  return [...new Set(ordered.map(getId))]
}

// Preserve the existing randomized order; append newly eligible cards in supplied order.
// For sorted queues, use the newly calculated order instead.
export function reconcileStudyQueue(previous: readonly string[], eligible: readonly string[], shuffle: boolean): string[] {
  const unique = [...new Set(eligible)]
  if (!shuffle) return unique
  const allowed = new Set(unique)
  const retained = [...new Set(previous)].filter(id => allowed.has(id))
  const retainedIds = new Set(retained)
  return [...retained, ...unique.filter(id => !retainedIds.has(id))]
}

// Visited cards retain their exact slots; only unvisited cards are permuted.
export function shuffleUnseenCards(queue: readonly string[], seen: ReadonlySet<string>, random: () => number = Math.random): string[] {
  const unseen = shuffleStudyItems(queue.filter(id => !seen.has(id)), random)
  let index = 0
  return queue.map(id => seen.has(id) ? id : unseen[index++])
}
