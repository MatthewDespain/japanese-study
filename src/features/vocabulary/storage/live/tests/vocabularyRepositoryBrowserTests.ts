import { openIndexedDbRepository } from '../../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import type { IndexedDbStudyRepository } from '../../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import type { VocabularyRepositoryRecords } from '../../migration/vocabularyMigration'
import { runVocabularyRepositorySessionTests } from './vocabularyRepositorySessionTests'

export async function runVocabularyRepositoryBrowserTests() {
  const opened: { name: string; repo: IndexedDbStudyRepository<VocabularyRepositoryRecords> }[] = []
  try {
    return await runVocabularyRepositorySessionTests(async () => {
      const name = 'japanese-study-f7c5d-test-' + crypto.randomUUID()
      const repo = await openIndexedDbRepository<VocabularyRepositoryRecords>({ name })
      opened.push({ name, repo })
      return repo
    })
  } finally {
    for (const item of opened) item.repo.close()
    await Promise.all(opened.map(({ name }) => new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(name)
      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(new Error('Temporary test database cleanup blocked.'))
    })))
  }
}
