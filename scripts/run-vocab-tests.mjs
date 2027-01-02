import { createServer } from 'vite'
import process from 'node:process'

const suites = [
  ['Shared settings automatic save queue', '/src/shared/settings/tests/autoSaveQueueTests.ts', 'runAutoSaveQueueTests', 10],
  ['Profile editor validation and persistence', '/src/shared/profile/tests/profileEditTests.ts', 'runProfileEditTests', 24],
  ['Settings page layout and navigation', '/src/features/settings/tests/settingsNavigationTests.tsx', 'runSettingsNavigationTests', 30],
  ['Settings-aware collection backup and recovery', '/src/app/collection/fullCollectionBackupTests.ts', 'runFullCollectionMemoryTests', 39],
  ['Shared preference migration and live persistence', '/src/shared/settings/tests/preferenceIntegrationTests.ts', 'runPreferenceIntegrationTests', 47],
  ['Shared settings persistence contracts', '/src/shared/settings/tests/settingsPersistenceTests.ts', 'runSettingsPersistenceTests', 57],
  ['Active profile and collection isolation', '/src/app/collection/profileIsolationTests.tsx', 'runProfileIsolationTests', 34],
  ['Shared settings and profile domain', '/src/shared/settings/tests/settingsDomainTests.ts', 'runSettingsDomainTests', 80],
  ['Kanji module lifecycle acceptance', '/src/app/collection/kanjiAcceptanceTests.ts', 'runKanjiAcceptanceTests', 47],
  ['Kanji Review integration and scoped refresh audit', '/src/features/kanji/storage/tests/kanjiReviewIntegrationAuditTests.ts', 'runKanjiReviewIntegrationAuditTests', 34],
  ['Kanji Review interface and availability', '/src/features/kanji/study/tests/kanjiReviewInterfaceTests.tsx', 'runKanjiReviewInterfaceTests', 57],
  ['Kanji Review repository transactions', '/src/features/kanji/storage/tests/kanjiReviewRepositoryTests.ts', 'runKanjiReviewRepositoryTests', 75],
  ['Kanji Review foundation', '/src/features/kanji/study/tests/kanjiReviewFoundationTests.ts', 'runKanjiReviewFoundationTests', 63],
  ['Kanji Typed Answer Practice', '/src/features/kanji/study/tests/kanjiTypedAnswerTests.tsx', 'runKanjiTypedAnswerTests', 48],
  ['Kanji multiple-choice questions and shared quiz UI', '/src/features/kanji/study/tests/kanjiMultipleChoiceTests.tsx', 'runKanjiMultipleChoiceTests', 33],
  ['Kanji Practice flashcards and shared UI', '/src/features/kanji/study/tests/kanjiPracticeTests.tsx', 'runKanjiPracticeTests', 46],
  ['Kanji study adapter, pool and preferences', '/src/features/kanji/study/tests/kanjiStudyPoolTests.ts', 'runKanjiStudyPoolTests', 74],
  ['Settings data sources and licenses', '/src/features/settings/tests/dataSourcesSettingsTests.tsx', 'runDataSourcesSettingsTests', 5],
  ['Library viewport and discard Escape preferences', '/src/shared/library/tests/libraryViewportTests.ts', 'runLibraryViewportTests', 20],
  ['Shared entry discard', '/src/shared/library/tests/entryDiscardTests.tsx', 'runEntryDiscardTests', 11],
  ['Vocabulary inline Japanese input', '/src/features/vocabulary/library/tests/vocabularyJapaneseInputTests.ts', 'runVocabularyJapaneseInputTests', 15],
  ['Shared notes presentation', '/src/shared/library/tests/notesPresentationTests.tsx', 'runNotesPresentationTests', 9],
  ['Vocabulary notes forms', '/src/features/vocabulary/library/tests/vocabularyNotesTests.tsx', 'runVocabularyNotesTests', 12],
  ['Kanji component normalization', '/src/features/kanji/reference/tests/kanjiComponentNormalizationTests.ts', 'runKanjiComponentNormalizationTests', 26],
  ['Kanji reference detail presentation', '/src/features/kanji/reference/tests/kanjiReferenceDetailsTests.tsx', 'runKanjiReferenceDetailsTests', 36],
  ['Kanji importer', '/src/features/kanji/import/tests/kanjiImportTests.ts', 'runKanjiImportTests', 79],
  ['Kanji Library filtering and rendering', '/src/features/kanji/library/tests/kanjiLibraryTests.tsx', 'runKanjiLibraryTests', 65],
  ['Kanji reference data contracts', '/src/features/kanji/reference/tests/kanjiReferenceTests.ts', 'runKanjiReferenceTests', 55],
  ['IndexedDB schema opening lifecycle', '/src/shared/storage/repository/tests/schemaLifecycleTests.ts', 'runSchemaLifecycleTests', 5],
  ['Kanji storage activation and shared hierarchy', '/src/app/collection/kanjiActivationTests.ts', 'runKanjiActivationTests', 22],
  ['Kanji record models and history integrity', '/src/features/kanji/storage/tests/kanjiRecordTests.ts', 'runKanjiRecordTests', 34],
  ['Kanji repository and transactions', '/src/features/kanji/storage/tests/kanjiRepositoryTests.ts', 'runKanjiRepositoryTests', 82],
  ['Kanji domain types and validation', '/src/features/kanji/tests/kanjiDomainTests.ts', 'runKanjiDomainTests', 121],
  ['Vocabulary shared folder deletion', '/src/app/collection/vocabularySharedFolderDeletionTests.ts', 'runVocabularySharedFolderDeletionTests', 7],
  ['Library preferences persistence', '/src/shared/library/tests/libraryPreferencesTests.ts', 'runLibraryPreferencesTests', 17],
  ['Shared folder delete presentation', '/src/features/grammar/library/tests/sharedFolderDeletePresentationTests.tsx', 'runSharedFolderDeletePresentationTests', 6],
  ['Grammar module lifecycle acceptance', '/src/app/collection/grammarAcceptanceTests.ts', 'runGrammarAcceptanceTests', 45],
  ['Grammar Review integration and scoped refresh audit', '/src/features/grammar/storage/tests/grammarReviewIntegrationAuditTests.ts', 'runGrammarReviewIntegrationAuditTests', 25],
  ['Grammar Review UI metadata synchronization', '/src/features/grammar/study/tests/grammarReviewTestSynchronizationTests.ts', 'runGrammarReviewTestSynchronizationTests', 6],
  ['Grammar Review UI cleanup lifecycle', '/src/features/grammar/study/tests/grammarReviewTestCleanupTests.ts', 'runGrammarReviewTestCleanupTests', 6],
  ['Grammar Review interface and availability', '/src/features/grammar/study/tests/grammarReviewInterfaceTests.tsx', 'runGrammarReviewInterfaceTests', 51],
  ['Grammar Review repository transactions', '/src/features/grammar/storage/tests/grammarReviewRepositoryTests.ts', 'runGrammarReviewRepositoryTests', 65],
  ['Grammar Review foundation', '/src/features/grammar/study/tests/grammarReviewFoundationTests.ts', 'runGrammarReviewFoundationTests', 54],
  ['Grammar Typed-Answer Practice', '/src/features/grammar/study/tests/grammarTypedAnswerTests.tsx', 'runGrammarTypedAnswerTests', 51],
  ['Grammar Multiple-Choice Practice', '/src/features/grammar/study/tests/grammarMultipleChoiceTests.tsx', 'runGrammarMultipleChoiceTests', 46],
  ['Grammar Practice flashcards and shared UI', '/src/features/grammar/study/tests/grammarPracticeTests.tsx', 'runGrammarPracticeTests', 42],
  ['Grammar study adapter, pool and preferences', '/src/features/grammar/study/tests/grammarStudyPoolTests.ts', 'runGrammarStudyPoolTests', 65],
  ['Cross-module reusable library, importer and record diff', '/src/shared/library/tests/libraryReuseTests.ts', 'runLibraryReuseTests', 21],
  ['Full collection backup and recovery', '/src/app/collection/collectionBackupTests.ts', 'runCollectionBackupTests', 92],
  ['Grammar repository and transactions', '/src/features/grammar/storage/tests/grammarRepositoryTests.ts', 'runGrammarRepositoryTests', 58],
  ['Grammar Library filtering and rendering', '/src/features/grammar/library/tests/grammarLibraryTests.tsx', 'runGrammarLibraryTests', 113],
  ['Grammar importer', '/src/features/grammar/import/tests/grammarImportTests.ts', 'runGrammarImportTests', 46],
  ['Grammar management and shared hierarchy', '/src/features/grammar/library/tests/grammarManagementTests.ts', 'runGrammarManagementTests', 28],
  ['Shared folder live activation', '/src/features/vocabulary/storage/migration/sharedFolders/tests/sharedFolderActivationTests.ts', 'runSharedFolderActivationTests', 44],
  ['Shared folder migration and recovery', '/src/features/vocabulary/storage/migration/sharedFolders/tests/sharedFolderMigrationTests.ts', 'runSharedFolderMigrationTests', 25],
  ['Shared folder repository', '/src/shared/folders/repository/tests/sharedFolderRepositoryTests.ts', 'runSharedFolderRepositoryTests', 62],
  ['Multi-scope repository contracts', '/src/shared/storage/repository/tests/multiScopeRepositoryTests.ts', 'runMultiScopeRepositoryTests', 46],
  ['Shared inline furigana', '/src/shared/japanese/tests/inlineFuriganaTests.tsx', 'runInlineFuriganaTests', 30],
  ['Grammar domain types and validation', '/src/features/grammar/tests/grammarDomainTests.ts', 'runGrammarDomainTests', 63],
  ['Scoped vocabulary hydration', '/src/features/vocabulary/storage/live/tests/vocabularyScopedHydrationTests.ts', 'runVocabularyScopedHydrationTests', 52],
  ['Stable repository ordering', '/src/features/vocabulary/storage/live/tests/vocabularyStableOrderTests.ts', 'runVocabularyStableOrderTests', 26],
  ['Targeted Vocabulary Library commands', '/src/features/vocabulary/storage/live/tests/vocabularyLibraryCommandTests.ts', 'runVocabularyLibraryCommandTests', 34],
  ['IndexedDB read benchmark verification', '/src/features/vocabulary/benchmarks/vocabularyReadBenchmarkTests.ts', 'runVocabularyReadBenchmarkTests', 27],
  ['IndexedDB transaction benchmark verification', '/src/features/vocabulary/benchmarks/vocabularyTransactionBenchmarkTests.ts', 'runVocabularyTransactionBenchmarkTests', 40],
  ['IndexedDB capacity and encoding audit', '/src/features/vocabulary/benchmarks/vocabularyIndexedDbCapacityTests.ts', 'runVocabularyIndexedDbCapacityTests', 31],
  ['Vocabulary recovery and transaction verification', '/src/features/vocabulary/storage/live/tests/vocabularyRecoveryTests.ts', 'runVocabularyRecoveryTests', 64],
  ['Vocabulary incremental review storage', '/src/features/vocabulary/storage/live/tests/vocabularyReviewRepositoryTests.ts', 'runVocabularyReviewRepositoryTests', 60],
  ['Vocabulary live repository integration', '/src/features/vocabulary/storage/live/tests/vocabularyRepositorySessionTests.ts', 'runVocabularyRepositorySessionTests', 40],
  ['Vocabulary legacy migration and backup', '/src/features/vocabulary/storage/migration/tests/vocabularyMigrationTests.ts', 'runVocabularyMigrationTests', 56],
  ['Compact IndexedDB history codec', '/src/shared/storage/repository/tests/reviewCodecTests.ts', 'runReviewCodecTests', 42],
  ['Shared asynchronous repository contracts', '/src/shared/storage/repository/tests/repositoryContractTests.ts', 'runRepositoryContractTests', 64],
  ['Vocabulary persistence performance audit', '/src/features/vocabulary/benchmarks/vocabularyPersistenceAuditTests.ts', 'runVocabularyPersistenceAuditTests', 20],
  ['Vocabulary storage capacity audit', '/src/features/vocabulary/benchmarks/vocabularyStorageAuditTests.ts', 'runVocabularyStorageAuditTests', 20],
  ['Vocabulary study memoization', '/src/features/vocabulary/study/tests/vocabularyStudyMemoTests.ts', 'runVocabularyStudyMemoTests', 43],
  ['Vocabulary MCQ cache equivalence', '/src/features/vocabulary/study/tests/vocabularyMcqCacheTests.ts', 'runVocabularyMcqCacheTests', 26],
  ['Review eligibility snapshot', '/src/features/vocabulary/study/tests/vocabularyEligibilitySnapshotTests.ts', 'runVocabularyEligibilitySnapshotTests', 33],
  ['Vocabulary sorting equivalence', '/src/features/vocabulary/library/tests/vocabularySortTests.ts', 'runVocabularySortTests', 18],
  ['Shared search index', '/src/shared/library/tests/searchIndexTests.ts', 'runSearchIndexTests', 10],
  ['Vocabulary search index equivalence', '/src/features/vocabulary/library/tests/vocabularySearchIndexTests.ts', 'runVocabularySearchIndexTests', 27],
  ['Shared folder membership indexing', '/src/features/vocabulary/folders/tests/membershipIndexTests.ts', 'runMembershipIndexTests', 26],
  ['Vocabulary benchmark fixtures and operations', '/src/features/vocabulary/benchmarks/vocabularyFixtureTests.ts', 'runVocabularyFixtureTests', 24],
  ['Shared revisioned storage boundary', '/src/shared/storage/tests/revisionedStoreTests.ts', 'runRevisionedStoreTests', 22],
  ['Shared incorrect-answer retry rounds', '/src/shared/study/tests/retryTests.ts', 'runRetryTests', 26],
  ['Shared Typed Answer history and validation', '/src/shared/study/tests/typedAnswerTests.ts', 'runTypedAnswerTests', 36],
  ['Vocabulary Typed Answer acceptance', '/src/features/vocabulary/study/tests/vocabularyTypedAnswerTests.ts', 'runVocabularyTypedAnswerTests', 12],
  ['Vocabulary sorting and Review folder counts', '/src/features/vocabulary/study/tests/vocabularySortingCountsTests.ts', 'runVocabularySortingCountsTests', 26],
  ['Vocabulary study progress view', '/src/features/vocabulary/library/tests/vocabularyStudyProgressTests.ts', 'runVocabularyStudyProgressTests', 15],
  ['Extended card metadata', '/src/features/vocabulary/study/tests/vocabularyCardMetadataTests.ts', 'runVocabularyCardMetadataTests', 43],
  ['Shared study UI controls and dialogs', '/src/shared/study/tests/studyUiTests.tsx', 'runStudyUiTests', 45],
  ['Shared furigana alignment', '/src/shared/japanese/tests/furiganaTests.ts', 'runFuriganaTests', 14],
  ['Review completion and forecast', '/src/shared/study/tests/reviewCompletionTests.ts', 'runReviewCompletionTests', 22],
  ['Review session progress and undo', '/src/shared/study/tests/reviewProgressTests.ts', 'runReviewProgressTests', 23],
  ['Vocabulary Review interface foundation', '/src/features/vocabulary/study/tests/vocabularyReviewFoundationTests.ts', 'runVocabularyReviewFoundationTests', 22],
  ['Review lifecycle and persistence safety', '/src/features/vocabulary/study/tests/reviewLifecycleTests.ts', 'runReviewLifecycleTests', 38],
  ['Vocabulary scheduled review integration', '/src/features/vocabulary/study/tests/vocabularyReviewTests.ts', 'runVocabularyReviewTests', 49],
  ['Shared SM-2 scheduling', '/src/shared/study/scheduling/tests/sm2SchedulerTests.ts', 'runSm2SchedulerTests', 68],
  ['Quiz history', '/src/shared/study/tests/quizHistoryTests.ts', 'runQuizHistoryTests', 17],
  ['Study direction and completion', '/src/shared/study/tests/studyCompletionTests.ts', 'runStudyCompletionTests', 31],
  ['Persistent page tabs', '/src/shared/navigation/tests/tabStorageTests.ts', 'runTabStorageTests', 8],
  ['Vocabulary multiple choice', '/src/features/vocabulary/study/tests/vocabularyMultipleChoiceTests.ts', 'runVocabularyMultipleChoiceTests', 31],
  ['Study preferences and ordering', '/src/features/vocabulary/study/tests/studyPreferencesTests.ts', 'runStudyPreferencesTests', 48],
  ['Vocabulary Practice integration', '/src/features/vocabulary/study/tests/vocabularyPracticeTests.ts', 'runVocabularyPracticeTests', 13],
  ['Shared study foundation', '/src/shared/study/tests/studyFoundationTests.ts', 'runStudyFoundationTests', 27],
  ['Folder foundation', '/src/features/vocabulary/folders/tests/folderTests.ts', 'runFolderTests', 92],
  ['Shared folder storage and Vocabulary compatibility', '/src/features/vocabulary/folders/tests/sharedFolderStorageTests.ts', 'runSharedFolderStorageTests', 24],
  ['Vocabulary storage and flashcard preservation', '/src/features/vocabulary/storage/tests/vocabularyStorageTests.ts', 'runVocabularyStorageTests', 17],
  ['Shared folder UI', '/src/shared/folders/tests/folderUiTests.tsx', 'runFolderUiTests', 23],
  ['Shared library foundation', '/src/shared/library/tests/libraryFoundationTests.tsx', 'runLibraryFoundationTests', 50],
  ['Vocabulary library search and entry writes', '/src/features/vocabulary/library/tests/vocabularyLibraryTests.ts', 'runVocabularyLibraryTests', 19],
  ['Shared import foundation', '/src/shared/import/tests/importFoundationTests.tsx', 'runImportFoundationTests', 25],
  ['Vocabulary import foundation', '/src/features/vocabulary/import/tests/vocabImportTests.ts', 'runVocabImportTests', 85],
  ['Vocabulary import batch operations', '/src/features/vocabulary/import/tests/vocabImportBatchTests.ts', 'runVocabImportBatchTests', 42],
  ['Bulk assignment calculations', '/src/features/vocabulary/folders/tests/bulkFolderAssignmentTests.ts', 'runBulkFolderAssignmentTests', 39],
  ['Bulk assignment storage', '/src/features/vocabulary/folders/tests/bulkAssignmentStorageTests.ts', 'runBulkAssignmentStorageTests', 40],
  ['Bulk vocabulary deletion', '/src/features/vocabulary/library/tests/bulkVocabularyDeletionTests.ts', 'runBulkVocabularyDeletionTests', 33],
  ['Storage integrity diagnostics', '/src/features/vocabulary/diagnostics/tests/vocabularyDiagnosticsTests.ts', 'runVocabularyDiagnosticsTests', 28],
  ['Vocabulary folder display', '/src/features/vocabulary/folders/tests/vocabularyFolderDisplayTests.ts', 'runVocabularyFolderDisplayTests', 24],
  ['Vocabulary drag requests', '/src/features/vocabulary/folders/tests/vocabularyDropTests.ts', 'runVocabularyDropTests', 10],
  ['Individual folder drop validation', '/src/features/vocabulary/folders/tests/folderDropTests.ts', 'runFolderDropTests', 12],
  ['Bulk folder movement', '/src/features/vocabulary/folders/tests/bulkFolderMoveTests.ts', 'runBulkFolderMoveTests', 18],
  ['Folder drag assistance', '/src/features/vocabulary/folders/tests/folderDragAssistTests.ts', 'runFolderDragAssistTests', 25],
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
      const module = await server.ssrLoadModule(file)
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
