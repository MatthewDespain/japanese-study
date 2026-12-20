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

export function runVocabularyDiagnostics() {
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
  return { raw, normalized, errors, healthy }
}
