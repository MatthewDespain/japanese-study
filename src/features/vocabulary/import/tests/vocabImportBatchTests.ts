import type {
  VocabularyInput,
  VocabularyWord
} from '../../types/vocab'

import type { FolderNode } from '../../../../shared/folders/types'

import type {
  VocabularyFolderAssignment
} from '../../folders/types/folderAssignment'

import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'

import { buildVocabularyFolderNodes as buildFolderNodes } from '../../folders/utils/vocabularyFolderMembership'
import { getLessonFolderId } from '../../../../shared/folders/tree'

import { parseImportText, suggestColumnMapping } from '../utils/vocabularyImportSource'
import { validateImport } from '../utils/vocabImport'

import {
  prepareImportBatch,
  executeBulkImport
} from '../utils/vocabImportBatch'


export function runVocabImportBatchTests() {

  let passed = 0
  let failed = 0

  function assert(
    description: string,
    condition: boolean
  ) {

    if (condition) {

      passed++
      console.log(`✅ ${description}`)

    } else {

      failed++
      console.error(`❌ ${description}`)

    }
  }

  console.group('Vocabulary import batch tests')

  // ========================================
  // Test data
  // ========================================

  const nodes: FolderNode[] = buildFolderNodes([
    {
      id: 'test-folder-a',
      name: 'Test folder A',
      parentId: CUSTOM_CONTENT_FOLDER_ID,
      createdAt: 0,
      updatedAt: 0
    },
    {
      id: 'test-folder-b',
      name: 'Test folder B',
      parentId: CUSTOM_CONTENT_FOLDER_ID,
      createdAt: 0,
      updatedAt: 0
    }
  ])

  const assignment: VocabularyFolderAssignment = {

    academicFolderId: getLessonFolderId(
      'Japanese III',
      'Lesson 11'
    ),

    customFolderIds: [
      'test-folder-a',
      'test-folder-b'
    ]
  }

  const emptyAssignment: VocabularyFolderAssignment = {
    academicFolderId: null,
    customFolderIds: []
  }

  const existingWords: VocabularyWord[] = [
    {
      id: 'existing-word',
      japanese: '地理',
      furigana: '[ちり]',
      meaning: 'Geography',
      partOfSpeech: 'Noun',
      course: '',
      lesson: '',
      createdAt: 0,
      updatedAt: 0
    }
  ]

  const source = [
    'Japanese\tMeaning\tPOS\tNotes',
    '地[ち]理[り]\tGeography\tNoun\tDo not overwrite',
    '島[しま]\tIsland\tNoun\t"**Usage**\n- 島[しま]"',
    '旅行\tTravel\t',
    '楽[たのしむ\tTo enjoy\tう-Verb'
  ].join('\n')

  const document = parseImportText(source)

  const result = validateImport(
    document,
    suggestColumnMapping(document),
    existingWords
  )

  // ========================================
  // Mock storage operations
  // ========================================

  function createMockStorage({
    failVocabulary = false,
    failFolders = false,
    failRollback = false,
    throwVocabulary = false
  } = {}) {

    let vocabularyWrites = 0
    let folderWrites = 0
    let rollbackWrites = 0

    let savedInputs: VocabularyInput[] = []
    let savedIds: string[] = []

    let memberships: {
      wordId: string
      folderId: string
    }[] = []

    const callOrder: string[] = []

    return {

      operations: {

        addWords(
          inputs: VocabularyInput[],
          ids: string[]
        ) {

          callOrder.push('vocabulary')
          vocabularyWrites++

          if (throwVocabulary) {
            throw new Error('Simulated storage error')
          }

          if (failVocabulary) {
            return false
          }

          savedInputs = inputs
          savedIds = ids

          return true
        },

        assignImportedWords(
          ids: string[],
          folderIds: string[]
        ) {

          callOrder.push('folders')
          folderWrites++

          if (failFolders) {
            return false
          }

          memberships = ids.flatMap(
            wordId =>
              folderIds.map(folderId => ({
                wordId,
                folderId
              }))
          )

          return true
        },

        removeImportedWordMemberships(
          ids: string[]
        ) {

          callOrder.push('rollback')
          rollbackWrites++

          if (failRollback) {
            return false
          }

          memberships = memberships.filter(
            membership =>
              !ids.includes(membership.wordId)
          )

          return true
        }
      },

      getState() {
        return {
          vocabularyWrites,
          folderWrites,
          rollbackWrites,
          savedInputs,
          savedIds,
          memberships,
          callOrder
        }
      }
    }
  }

  // ========================================
  // Test group 1 — Batch preparation
  // ========================================

  console.group('1. Batch preparation')

  const prepared = prepareImportBatch(
    result.rows
      .filter(row => row.status === 'valid')
      .map(row => row.input),

    assignment,
    nodes,
    existingWords
  )

  assert(
    'Prepares only the supplied valid entries',
    prepared.length === 2
  )

  assert(
    'Generates unique vocabulary IDs',
    new Set(prepared.map(word => word.id)).size === 2
  )

  assert(
    'Does not reuse existing vocabulary IDs',
    prepared.every(
      word => word.id !== existingWords[0].id
    )
  )

  assert(
    'Derives academic course',
    prepared.every(
      word => word.input.course === 'Japanese III'
    )
  )

  assert(
    'Derives academic lesson',
    prepared.every(
      word => word.input.lesson === 'Lesson 11'
    )
  )

  assert(
    'Preserves empty optional fields',
    prepared.some(
      word =>
        word.input.japanese === '旅行' &&
        word.input.furigana === '' &&
        word.input.partOfSpeech === ''
    )
  )

  console.groupEnd()

  // ========================================
  // Test group 2 — Successful import
  // ========================================

  console.group('2. Successful import')

  const successfulStorage = createMockStorage()

  const successfulImport = executeBulkImport({
    result,
    assignment,
    nodes,
    existingWords,
    operations: successfulStorage.operations
  })

  const successState =
    successfulStorage.getState()

  assert('Batch preserves Notes on valid entries and skips duplicate notes',
    successState.savedInputs.find(input => input.japanese === '島')?.notes === '**Usage**\n- 島[しま]' &&
    successState.savedInputs.every(input => input.notes !== 'Do not overwrite'))

  assert(
    'Import succeeds',
    successfulImport.success
  )

  assert(
    'Uses one vocabulary write',
    successState.vocabularyWrites === 1
  )

  assert(
    'Uses one folder membership write',
    successState.folderWrites === 1
  )

  assert(
    'Saves exactly two valid words',
    successState.savedInputs.length === 2
  )

  assert(
    'Creates four custom folder memberships',
    successState.memberships.length === 4
  )

  assert(
    'Membership IDs match imported vocabulary IDs',
    successState.memberships.every(
      membership =>
        successState.savedIds.includes(
          membership.wordId
        )
    )
  )

  assert(
    'Saves folders before vocabulary',
    successState.callOrder.join(',') ===
      'folders,vocabulary'
  )

  assert(
    'Reports four flashcards expected from the save',
    successfulImport.success &&
    successfulImport.summary.flashcardsCreated === 4
  )

  assert(
    'Reports one skipped duplicate',
    successfulImport.success &&
    successfulImport.summary.duplicatesSkipped === 1
  )

  assert(
    'Reports one skipped invalid row',
    successfulImport.success &&
    successfulImport.summary.invalidSkipped === 1
  )

  assert(
    'Successful import does not roll back',
    successState.rollbackWrites === 0
  )

  assert(
    'Reports all three destination folders',
    successfulImport.success &&
    successfulImport.summary.destinations.length === 3
  )

  assert(
    'Includes the selected academic lesson',
    successfulImport.success &&
    successfulImport.summary.destinations.some(
      destination =>
        destination.folderId === assignment.academicFolderId
    )
  )

  assert(
    'Includes both custom folder destinations',
    successfulImport.success &&
    assignment.customFolderIds.every(folderId =>
      successfulImport.summary.destinations.some(
        destination => destination.folderId === folderId
      )
    )
  )

  assert(
    'Reports full destination paths',
    successfulImport.success &&
    successfulImport.summary.destinations.every(
      destination => destination.path.includes(' / ')
    )
  )

  console.groupEnd()

  // ========================================
  // Test group 3 — Default destination
  // ========================================

  console.group('3. Default destination')

  const defaultStorage = createMockStorage()

  const defaultImport = executeBulkImport({
    result,
    assignment: emptyAssignment,
    nodes,
    existingWords,
    operations: defaultStorage.operations
  })

  const defaultState = defaultStorage.getState()

  assert(
    'Import succeeds without folder assignments',
    defaultImport.success
  )

  assert(
    'No unnecessary folder write occurs',
    defaultState.folderWrites === 0
  )

  assert(
    'Academic metadata remains empty',
    defaultState.savedInputs.every(
      input =>
        input.course === '' &&
        input.lesson === ''
    )
  )

  assert(
    'Reports one default destination',
    defaultImport.success &&
    defaultImport.summary.destinations.length === 1
  )

  assert(
    'Reports Custom Content as the default destination',
    defaultImport.success &&
    defaultImport.summary.destinations[0]?.folderId ===
      CUSTOM_CONTENT_FOLDER_ID
  )

  assert(
    'Reports the correct default destination path',
    defaultImport.success &&
    defaultImport.summary.destinations[0]?.path ===
      'Custom Content'
  )

  console.groupEnd()

  // ========================================
  // Test group 4 — Folder save failure
  // ========================================

  console.group('4. Folder save failure')

  const folderFailureStorage = createMockStorage({
    failFolders: true
  })

  const folderFailure = executeBulkImport({
    result,
    assignment,
    nodes,
    existingWords,
    operations: folderFailureStorage.operations
  })

  assert(
    'Reports folder storage failure',
    !folderFailure.success
  )

  assert(
    'Does not attempt vocabulary storage',
    folderFailureStorage.getState()
      .vocabularyWrites === 0
  )

  console.groupEnd()

  // ========================================
  // Test group 5 — Vocabulary save failure
  // ========================================

  console.group('5. Vocabulary save failure')

  const vocabularyFailureStorage =
    createMockStorage({
      failVocabulary: true
    })

  const vocabularyFailure = executeBulkImport({
    result,
    assignment,
    nodes,
    existingWords,
    operations: vocabularyFailureStorage.operations
  })

  const failureState =
    vocabularyFailureStorage.getState()

  assert(
    'Reports vocabulary storage failure',
    !vocabularyFailure.success
  )

  assert(
    'Attempts exactly one rollback',
    failureState.rollbackWrites === 1
  )

  assert(
    'Removes all newly added memberships',
    failureState.memberships.length === 0
  )

  assert(
    'No vocabulary entries are saved',
    failureState.savedInputs.length === 0
  )

  console.groupEnd()

  // ========================================
  // Test group 6 — Rollback failure
  // ========================================

  console.group('6. Rollback failure')

  const rollbackFailureStorage = createMockStorage({
    failVocabulary: true,
    failRollback: true
  })

  const rollbackFailure = executeBulkImport({
    result,
    assignment,
    nodes,
    existingWords,
    operations: rollbackFailureStorage.operations
  })

  assert(
    'Reports unsuccessful import',
    !rollbackFailure.success
  )

  assert(
    'Explicitly reports rollback failure',
    !rollbackFailure.success &&
    rollbackFailure.rollbackFailed === true
  )

  console.groupEnd()

  // ========================================
  // Test group 7 — Invalid destinations
  // ========================================

  console.group('7. Invalid destinations')

  const invalidDestinationStorage =
    createMockStorage()

  const invalidDestination = executeBulkImport({
    result,
    assignment: {
      academicFolderId: null,
      customFolderIds: ['nonexistent-folder']
    },
    nodes,
    existingWords,
    operations: invalidDestinationStorage.operations
  })

  assert(
    'Rejects nonexistent destination folder',
    !invalidDestination.success
  )

  assert(
    'Performs no storage writes',
    invalidDestinationStorage.getState()
      .callOrder.length === 0
  )

  console.groupEnd()

  // ========================================
  // Test group 8 — Empty import
  // ========================================

  console.group('8. Empty import')

  const emptyStorage = createMockStorage()

  const emptyImport = executeBulkImport({
    result: {
      rows: [],
      summary: {
        total: 0,
        valid: 0,
        duplicate: 0,
        invalid: 0,
        warningRows: 0
      }
    },
    assignment,
    nodes,
    existingWords,
    operations: emptyStorage.operations
  })

  assert(
    'Rejects empty import',
    !emptyImport.success
  )

  assert(
    'Empty import performs no storage writes',
    emptyStorage.getState().callOrder.length === 0
  )

  console.groupEnd()

  // ========================================
  // Test group 9 — Unexpected vocabulary error
  // ========================================

  console.group('9. Unexpected vocabulary error')

  const throwingStorage = createMockStorage({
    throwVocabulary: true
  })

  const throwingImport = executeBulkImport({
    result,
    assignment,
    nodes,
    existingWords,
    operations: throwingStorage.operations
  })

  assert(
    'Handles thrown vocabulary storage error',
    !throwingImport.success
  )

  assert(
    'Rolls back memberships after thrown error',
    throwingStorage.getState()
      .memberships.length === 0
  )

  console.groupEnd()

  // ========================================
  // Final results
  // ========================================

  console.log(`Passed: ${passed}`)
  console.log(`Failed: ${failed}`)
  console.log(`Total: ${passed + failed}`)

  console.groupEnd()

  return {
    passed,
    failed,
    total: passed + failed
  }
}