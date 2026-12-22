import { RepositoryError } from '../contracts'
import type { RepositoryReadQuery, RepositoryRevision, RepositoryScope, RepositoryStore } from '../contracts'
import { canonicalJson } from './requestDigest'
import { INDEXES, PRIMARY_KEY } from './schema'
import type { StoredRecord } from './records'
import { scopeKey } from './records'
import { idbRequest } from './transactions'

type PageQuery<K extends RepositoryStore> = Extract<RepositoryReadQuery<K>, { kind: 'page' }>

/** Array prefix bounds: indexed components following the prefix are strings or
 * numbers, which sort strictly before the array sentinel. No artificial max ID. */
function prefixBounds(prefix: IDBValidKey[]): [IDBValidKey[], IDBValidKey[]] {
  return [prefix, [...prefix, []]]
}

function indexBounds<K extends RepositoryStore>(scope: RepositoryScope, query: PageQuery<K>): [IDBValidKey[], IDBValidKey[]] {
  const p = scopeKey(scope)
  const filter = query.filter
  switch (filter.kind) {
    case 'all': case 'byCardOrder': return prefixBounds(p)
    case 'byEntry': return prefixBounds([...p, filter.entryId])
    case 'byFolder': return prefixBounds([...p, filter.folderId])
    case 'byCard': return prefixBounds([...p, filter.cardId])
    case 'byParent': return prefixBounds([...p, JSON.stringify(filter.parentId)])
    case 'dueBy': return [p, [...p, filter.at, []]]
    case 'timeRange': return [[...p, filter.fromInclusive], [...p, filter.toExclusive]]
  }
}

function keyFor(record: StoredRecord, paths: string[]): IDBValidKey[] {
  return paths.map(path => path.split('.').reduce<unknown>((value, key) =>
    value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined, record) as IDBValidKey)
}

export async function readPage<K extends RepositoryStore>(
  scope: RepositoryScope, store: K, table: IDBObjectStore, query: PageQuery<K>, revision: RepositoryRevision
): Promise<{ values: StoredRecord[]; nextCursor: string | null }> {
  const name = query.filter.kind === 'byCardOrder' ? 'byCard' : query.filter.kind
  const source = name === 'all' ? table : table.index(name)
  const keyPaths = name === 'all' ? PRIMARY_KEY : INDEXES[store][name]
  const [lower, upper] = indexBounds(scope, query)
  const bounds = IDBKeyRange.bound(lower, upper, false, true)
  // A malformed record with missing indexed fields must not silently vanish
  // from the summary scan. Compare the scope counts in the same transaction.
  if (query.filter.kind === 'byCardOrder' && query.cursor === undefined) {
    const [primaryCount, indexCount] = await Promise.all([idbRequest(table.count(bounds)), idbRequest(source.count(bounds))])
    if (primaryCount !== indexCount) throw new RepositoryError('corrupt', 'History index does not cover the scope')
  }
  const signature = canonicalJson([scopeKey(scope), store, query.filter, revision])
  let range = bounds
  if (query.cursor !== undefined) {
    let last: IDBValidKey
    try {
      const parsed: unknown = JSON.parse(query.cursor)
      if (!Array.isArray(parsed) || parsed.length !== 2 || parsed[0] !== signature ||
          !Array.isArray(parsed[1]) || parsed[1].length !== keyPaths.length || !bounds.includes(parsed[1])) throw new Error('Invalid cursor')
      last = parsed[1]
    } catch { throw new RepositoryError('invalid-request', 'Invalid cursor') }
    if (await idbRequest(source.getKey(last)) === undefined) throw new RepositoryError('invalid-request', 'Cursor record does not exist')
    range = IDBKeyRange.bound(last, upper, true, true)
  }
  const values = await idbRequest(source.getAll(range, query.limit + 1)) as StoredRecord[]
  const page = values.slice(0, query.limit)
  const nextCursor = values.length > query.limit ? JSON.stringify([signature, keyFor(page[page.length - 1], keyPaths)]) : null
  return { values: page, nextCursor }
}
