import { readAuthority, verifyRetainedVocabulary } from '../storage/live/vocabularyAuthority'
import { assertUninitializedVocabulary, readVocabularyRecords, VOCABULARY_SCOPE } from '../storage/live/vocabularyRepositorySession'
import { openIndexedDbRepository } from '../../../shared/storage/repository/indexeddb/indexedDbRepository'
import type { VocabularyRepositoryRecords } from '../storage/migration/vocabularyMigration'
import { inspectVocabularyIntegrity } from './vocabularyDiagnostics'
import type { IntegrityReport } from './vocabularyDiagnostics'
import { createEmptyVocabulary, loadVocabulary, vocabularyStorageRevision } from '../storage/vocabStorage'
import { createEmptyFolderData, loadFolders, VOCABULARY_FOLDER_STORAGE_KEY } from '../folders/storage/folderStorage'

function printReport(label: string, report: IntegrityReport) {
  console.group(label)
  console.table(report.counts)
  console.table(report.checks.map(check => ({ check: check.name, status: check.issues.length ? 'FAIL' : 'PASS', issues: check.issues.length })))
  for (const check of report.checks) {
    if (check.issues.length) console.warn(check.name, check.issues)
  }
  console.log(`${report.passed} checks passed, ${report.failed} failed`)
  console.groupEnd()
}

export async function runVocabularyDiagnostics() {
  try {
    const marker = readAuthority(localStorage)
    const repo = await openIndexedDbRepository<VocabularyRepositoryRecords>()
    try {
      if (!marker) {
        const first = await repo.read(VOCABULARY_SCOPE, 'settings', { kind: 'keys', ids: ['study'] })
        if (first.revision !== null) throw new Error('Database exists without authority marker.')
        await assertUninitializedVocabulary(repo)
        if (readAuthority(localStorage)) throw new Error('Authority changed during diagnostics.')
      } else {
        if (marker.state !== 'active') throw new Error('IndexedDB activation or restore pending.')
        await verifyRetainedVocabulary(localStorage, marker)
        const { snapshot, revision, records } = await readVocabularyRecords(repo)
        if (JSON.stringify(readAuthority(localStorage)) !== JSON.stringify(marker)) throw new Error('Authority changed during diagnostics.')
        await verifyRetainedVocabulary(localStorage, marker)
        const normalized = inspectVocabularyIntegrity(snapshot.vocabulary, snapshot.folders)
        printReport('Active IndexedDB vocabulary (read-only)', normalized)
        console.log(normalized.failed ? 'STORAGE INTEGRITY ISSUES DETECTED' : 'STORAGE INTEGRITY VERIFIED (IndexedDB structural checks)')
        return { raw: null, normalized, errors: [], healthy: normalized.failed === 0, backend: 'indexeddb', revision, counts: { reviewHistory: records.reviewHistory.length, dailyUsage: records.dailyUsage.length } }
      }
    } finally { repo.close() }
  } catch (error) {
    console.error('IndexedDB diagnostics failed; no legacy fallback:', error)
    return { raw: null, normalized: null, errors: [String(error)], healthy: false, backend: 'indexeddb' }
  }
  let raw: IntegrityReport | null = null
  let normalized: IntegrityReport | null = null
  const errors: string[] = []
  console.group('Vocabulary storage integrity (read-only)')
  try {
    const vocabulary = vocabularyStorageRevision()
    const folders = localStorage.getItem(VOCABULARY_FOLDER_STORAGE_KEY)
    if (vocabulary === null) console.info('No saved vocabulary key; using empty dataset.')
    if (folders === null) console.info('No saved folder key; using empty dataset.')
    raw = inspectVocabularyIntegrity(vocabulary === null ? createEmptyVocabulary() : JSON.parse(vocabulary), folders === null ? createEmptyFolderData() : JSON.parse(folders))
    printReport('Raw storage', raw)
  } catch (error) {
    errors.push(`Raw storage: ${String(error)}`)
  }
  try {
    normalized = inspectVocabularyIntegrity(loadVocabulary(), loadFolders())
    printReport('Normalized storage (in-memory load)', normalized)
  } catch (error) {
    errors.push(`Normalized storage: ${String(error)}`)
  }
  for (const error of errors) console.error(error)
  const healthy = errors.length === 0 && raw?.failed === 0 && normalized?.failed === 0
  console.log(healthy ? 'STORAGE INTEGRITY VERIFIED (structural checks)' : 'STORAGE INTEGRITY ISSUES DETECTED — no data changed')
  console.groupEnd()
  return { raw, normalized, errors, healthy, backend: 'localStorage' }
}
