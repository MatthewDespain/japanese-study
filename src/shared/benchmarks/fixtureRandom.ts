/** Deterministic benchmark-only randomness. Does not affect production shuffling. */
export function fixtureRandom(seed: number): () => number {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Seed must be an unsigned 32-bit integer')
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

export interface BenchmarkOptions {
  size: number
  seed: number
  /** Maximum historical reviews per card; actual distribution is reported. */
  history: number
}

export interface BenchmarkOperation {
  name: string
  group: 'library' | 'study' | 'storage' | 'integrity'
  /** Slow membership scans are opt-in above this size. */
  expensive?: boolean
  run: () => unknown
}

export interface BenchmarkAdapter<Fixture> {
  name: string
  create: (options: BenchmarkOptions) => Fixture
  operations: (fixture: Fixture) => BenchmarkOperation[]
  summarize: (fixture: Fixture) => Record<string, unknown>
  /** Named persisted collections, serialized by the runner outside timed operations. */
  collections: (fixture: Fixture) => Record<string, unknown>
}
