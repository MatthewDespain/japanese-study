import { createServer } from 'vite'
import process from 'node:process'

const suites = [
  ['Vocabulary import foundation', 'vocabImportTests', 'runVocabImportTests', 58],
  ['Vocabulary import batch operations', 'vocabImportBatchTests', 'runVocabImportBatchTests', 41],
  ['Bulk assignment calculations', 'bulkFolderAssignmentTests', 'runBulkFolderAssignmentTests', 39],
  ['Bulk assignment storage', 'bulkAssignmentStorageTests', 'runBulkAssignmentStorageTests', 40],
  ['Bulk vocabulary deletion', 'bulkVocabularyDeletionTests', 'runBulkVocabularyDeletionTests', 33],
  ['Storage integrity diagnostics', 'vocabularyDiagnosticsTests', 'runVocabularyDiagnosticsTests', 28],
  ['Vocabulary folder display', 'vocabularyFolderDisplayTests', 'runVocabularyFolderDisplayTests', 18],
  ['Vocabulary drag requests', 'vocabularyDropTests', 'runVocabularyDropTests', 12],
  ['Individual folder drop validation', 'folderDropTests', 'runFolderDropTests', 12],
  ['Bulk folder movement', 'bulkFolderMoveTests', 'runBulkFolderMoveTests', 18],
  ['Folder drag assistance', 'folderDragAssistTests', 'runFolderDragAssistTests', 15],
]

let server
let passed = 0
let failed = 0
let suiteFailures = 0
let completed = 0
try {
  server = await createServer({
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  })

  for (const [name, file, exportName, expected] of suites) {
    console.log(`\n=== ${name} ===`)
    try {
      const module = await server.ssrLoadModule(`/src/utils/${file}.ts`)
      const run = module[exportName]
      if (typeof run !== 'function') throw new Error(`Missing export: ${exportName}`)
      const result = await run()
      if (!result || !Number.isSafeInteger(result.passed) || !Number.isSafeInteger(result.failed) || result.passed < 0 || result.failed < 0) {
        throw new Error('Test suite did not return valid passed/failed counts.')
      }
      passed += result.passed
      failed += result.failed
      completed++
      if (result.failed !== 0 || result.passed + result.failed !== expected) {
        suiteFailures++
        console.error(`Suite failed verification: expected ${expected} assertions; received ${result.passed} passed, ${result.failed} failed.`)
      } else {
        console.log(`Verified: ${result.passed}/${expected}`)
      }
    } catch (error) {
      suiteFailures++
      console.error(`${name} could not complete:`, error)
    }
  }
} catch (error) {
  suiteFailures++
  console.error('Unable to initialize test runner:', error)
} finally {
  try {
    await server?.close()
  } catch (error) {
    suiteFailures++
    console.error('Unable to close test runner:', error)
  }
}

const expectedTotal = suites.reduce((total, suite) => total + suite[3], 0)
console.log('\n=== Vocabulary regression summary ===')
console.log(`Suites completed: ${completed}/${suites.length}`)
console.log(`Assertions: ${passed} passed, ${failed} failed; ${expectedTotal} expected`)
if (suiteFailures || failed || passed !== expectedTotal || completed !== suites.length) {
  console.error('REGRESSION CHECK FAILED')
  process.exitCode = 1
} else {
  console.log('ALL REGRESSION CHECKS PASSED')
}
