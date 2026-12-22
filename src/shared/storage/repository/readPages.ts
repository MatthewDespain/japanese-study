import type { AsyncStudyRepository, RepositoryFilters, RepositoryRecords, RepositoryScope, RepositoryStore } from './contracts'

/** Revision-pinned bounded pages, with progress checks. Consumers may reduce
 * each page immediately instead of building a full in-memory result. */
export async function* readRepositoryPages<R extends RepositoryRecords, K extends RepositoryStore>(
  repo: AsyncStudyRepository<R>, scope: RepositoryScope, store: K, filter: RepositoryFilters[K], revision: string, limit = 500
): AsyncGenerator<readonly R[K][]> {
  let cursor: string | undefined
  const seen = new Set<string>()
  do {
    const page = await repo.read(scope, store, { kind: 'page', filter, limit, ...(cursor === undefined ? {} : { cursor }) }, revision)
    if (page.revision !== revision || page.records.length > limit) throw new Error('Invalid or changed repository page: ' + store)
    yield page.records
    cursor = page.nextCursor ?? undefined
    if (cursor !== undefined) {
      if (!page.records.length || seen.has(cursor)) throw new Error('Invalid repository cursor.')
      seen.add(cursor)
    }
  } while (cursor !== undefined)
}
