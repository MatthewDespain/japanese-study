import { REPOSITORY_STORES } from './contracts'
import type { RepositoryMutation, RepositoryRecords, RepositoryStore } from './contracts'
import { canonicalJson } from './indexeddb/requestDigest'

export type RepositoryRecordTables<R extends RepositoryRecords> = { [K in RepositoryStore]: readonly R[K][] }

/** Exact logical diff of already-validated, complete tables. Does not allocate
 * positions, normalize fields or validate domain relationships. Preserve
 * store order, desired-row write order and prior-row delete order. */
export function diffRepositoryRecords<R extends RepositoryRecords>(before: RepositoryRecordTables<R>, after: RepositoryRecordTables<R>): RepositoryMutation<R>[] {
  const mutations: RepositoryMutation<R>[] = []
  function diff<K extends RepositoryStore>(store: K) {
    const old = new Map(before[store].map(row => [row.id, row]))
    for (const record of after[store]) {
      const predecessor = old.get(record.id)
      if (!predecessor || canonicalJson(predecessor) !== canonicalJson(record)) {
        mutations.push({ store, kind: predecessor ? 'replace' : 'insert', record } as RepositoryMutation<R>)
      }
      old.delete(record.id)
    }
    for (const id of old.keys()) mutations.push({ store, kind: 'delete', id })
  }
  for (const store of REPOSITORY_STORES) diff(store)
  return mutations
}
