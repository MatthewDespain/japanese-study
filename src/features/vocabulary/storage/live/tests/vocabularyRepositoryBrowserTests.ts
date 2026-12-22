import { openIndexedDbRepository } from '../../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import type { IndexedDbStudyRepository } from '../../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import type { VocabularyRepositoryRecords } from '../../migration/vocabularyMigration'
import { runVocabularyRepositorySessionTests } from './vocabularyRepositorySessionTests'
import { runVocabularyLibraryCommandTests } from './vocabularyLibraryCommandTests'

import { runVocabularyScopedHydrationTests } from './vocabularyScopedHydrationTests'
import { runVocabularyStableOrderTests } from './vocabularyStableOrderTests'

export async function runVocabularyRepositoryBrowserTests() {
  const opened: { name: string; repo: IndexedDbStudyRepository<VocabularyRepositoryRecords> }[] = []
  try {
    const makeRepo = async () => {
      const name = 'japanese-study-f7c5d-test-' + crypto.randomUUID()
      const repo = await openIndexedDbRepository<VocabularyRepositoryRecords>({ name })
      opened.push({ name, repo })
      return repo
    }
    const integration = await runVocabularyRepositorySessionTests(makeRepo)
    const targeted = await runVocabularyLibraryCommandTests(makeRepo)
    const stable = await runVocabularyStableOrderTests(makeRepo)
    const scoped = await runVocabularyScopedHydrationTests(makeRepo)
    return { passed: integration.passed + targeted.passed + stable.passed + scoped.passed, failed: integration.failed + targeted.failed + stable.failed + scoped.failed, failures: [...integration.failures, ...targeted.failures, ...stable.failures, ...scoped.failures], integration, targeted, stable, scoped }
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
