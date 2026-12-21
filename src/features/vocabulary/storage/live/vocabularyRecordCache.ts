import { REPOSITORY_STORES } from '../../../../shared/storage/repository/contracts'
import type { RepositoryMutation, RepositoryStore } from '../../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import type { VocabularyMigrationRecords, VocabularyRepositoryRecords } from '../migration/vocabularyMigration'

type Tables = { [K in RepositoryStore]: Map<string, VocabularyRepositoryRecords[K]> }

/** Private write-through index of the last committed revision. No array of
 * unrelated history is copied or serialized to prepare an incremental review. */
export class VocabularyRecordCache {
  private tables: Tables
  constructor(records: VocabularyMigrationRecords) {
    this.tables = Object.fromEntries(REPOSITORY_STORES.map(store => [store, new Map(records[store].map(row => [row.id, row]))])) as Tables
  }
  get<K extends RepositoryStore>(store: K, id: string): VocabularyRepositoryRecords[K] | undefined {
    return this.tables[store].get(id)
  }
  has<K extends RepositoryStore>(store: K, id: string): boolean {
    return this.tables[store].has(id)
  }
  upsert<K extends RepositoryStore>(store: K, record: VocabularyRepositoryRecords[K]): RepositoryMutation<VocabularyRepositoryRecords>[] {
    const old = this.get(store, record.id)
    return old && canonicalJson(old) === canonicalJson(record) ? [] :
      [{ store, kind: old ? 'replace' : 'insert', record } as RepositoryMutation<VocabularyRepositoryRecords>]
  }
  /** Only called after a confirmed transaction receipt. */
  apply(mutations: readonly RepositoryMutation<VocabularyRepositoryRecords>[]) {
    for (const mutation of mutations) {
      const table: Map<string, VocabularyRepositoryRecords[RepositoryStore]> = this.tables[mutation.store]
      if (mutation.kind === 'delete') table.delete(mutation.id)
      else table.set(mutation.record.id, mutation.record)
    }
  }
  /** Generic Library compound commands still use the complete projection. */
  records(): VocabularyMigrationRecords {
    return Object.fromEntries(REPOSITORY_STORES.map(store => [store, [...this.tables[store].values()]])) as VocabularyMigrationRecords
  }
}
