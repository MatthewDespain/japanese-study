import type {
  VocabularyInput,
  VocabularyWord
} from '../../types/vocab'

import type { FolderNode } from '../../../../shared/folders/types'

import type {
  VocabularyFolderAssignment
} from '../../folders/types/folderAssignment'

import type {
  BulkImportResult,
  PreparedImportWord,
  ImportValidationResult
} from '../types/vocabImport'

import {
  normalizeAssignment,
  applyFolderAssignment
} from '../../folders/utils/folderAssignmentUtils'

import {
  getImportableVocabulary
} from './vocabImport'

import { getFolderPath } from '../../../../shared/folders/tree'

import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'

// ========================================
// Storage operation callbacks
// ========================================

export interface BulkImportOperations {

  addWords: (
    inputs: VocabularyInput[],
    wordIds: string[]
  ) => boolean

  assignImportedWords: (
    wordIds: string[],
    folderIds: string[]
  ) => boolean

  removeImportedWordMemberships: (
    wordIds: string[]
  ) => boolean

}


// ========================================
// Bulk import configuration
// ========================================

interface BulkImportOptions {

  result: ImportValidationResult

  assignment: VocabularyFolderAssignment

  nodes: FolderNode[]

  existingWords: VocabularyWord[]

  operations: BulkImportOperations

}


// ========================================
// Prepare vocabulary entries
// ========================================

export function prepareImportBatch(
  inputs: VocabularyInput[],
  assignment: VocabularyFolderAssignment,
  nodes: FolderNode[],
  existingWords: VocabularyWord[]
): PreparedImportWord[] {

  const validAssignment =
    normalizeAssignment(
      assignment,
      nodes
    )

  const usedIds = new Set(
    existingWords.map(word => word.id)
  )

  return inputs.map(input => {

    let id = crypto.randomUUID()

    // Prevent even unlikely ID collisions.

    while (usedIds.has(id)) {
      id = crypto.randomUUID()
    }

    usedIds.add(id)

    return {
      id,

      input: applyFolderAssignment(
        input,
        validAssignment,
        nodes
      )
    }
  })
}


// ========================================
// Execute bulk import
// ========================================

export function executeBulkImport({
  result,
  assignment,
  nodes,
  existingWords,
  operations
}: BulkImportOptions): BulkImportResult {

  // Extract only validated, importable rows.

  const inputs =
    getImportableVocabulary(result)

  if (inputs.length === 0) {
    return {
      success: false,
      error: 'There are no valid vocabulary entries to import.'
    }
  }

  // ========================================
  // Validate destination folders
  // ========================================

  const validAssignment =
    normalizeAssignment(
      assignment,
      nodes
    )

  const requestedCustomIds = new Set(
    assignment.customFolderIds
  )

  const assignmentChanged =

    assignment.academicFolderId !==
      validAssignment.academicFolderId ||

    requestedCustomIds.size !==
      validAssignment.customFolderIds.length ||

    validAssignment.customFolderIds.some(
      id => !requestedCustomIds.has(id)
    )

  // Do not silently import to a different
  // destination if a folder was removed.

  if (assignmentChanged) {
    return {
      success: false,
      error:
        'One or more destination folders are no longer available. ' +
        'Review your folder assignments and try again.'
    }
  }

  // ========================================
  // Prepare vocabulary and IDs
  // ========================================

  const batch = prepareImportBatch(
    inputs,
    validAssignment,
    nodes,
    existingWords
  )

  const wordIds = batch.map(
    word => word.id
  )

  const vocabularyInputs = batch.map(
    word => word.input
  )

  const hasCustomAssignments =
    validAssignment.customFolderIds.length > 0

  const destinationIds = [
    ...(validAssignment.academicFolderId
      ? [validAssignment.academicFolderId]
      : []),
    ...validAssignment.customFolderIds
  ]

  if (destinationIds.length === 0) {
    destinationIds.push(CUSTOM_CONTENT_FOLDER_ID)
  }

  const destinations = [...new Set(destinationIds)].map(folderId => ({
    folderId,
    path: getFolderPath(nodes, folderId)
  }))

  // ========================================
  // Save custom folder memberships
  // ========================================

  if (hasCustomAssignments) {

    const membershipsSaved =
      operations.assignImportedWords(
        wordIds,
        validAssignment.customFolderIds
      )

    if (!membershipsSaved) {
      return {
        success: false,
        error:
          'Unable to save folder assignments. ' +
          'No vocabulary was imported.'
      }
    }
  }

  // ========================================
  // Save vocabulary and flashcards
  // ========================================

  let vocabularySaved: boolean

    try {
    vocabularySaved = operations.addWords(
        vocabularyInputs,
        wordIds
    )
    } catch {
    vocabularySaved = false
    }

  // ========================================
  // Roll back memberships on failure
  // ========================================

  if (!vocabularySaved) {

    let rollbackSucceeded = true

    if (hasCustomAssignments) {

      try {

        rollbackSucceeded =
          operations.removeImportedWordMemberships(
            wordIds
          )

      } catch {

        rollbackSucceeded = false

      }
    }

    if (!rollbackSucceeded) {
      return {
        success: false,
        rollbackFailed: true,
        error:
          'Vocabulary could not be saved, and the new ' +
          'folder memberships could not be removed. ' +
          'No vocabulary import was confirmed. ' +
          'Check browser storage before attempting another import.'
      }
    }

    return {
      success: false,
      error:
        'Unable to save vocabulary. ' +
        'No words were imported. ' +
        'Existing folder assignments were preserved.'
    }
  }

  // ========================================
  // Successful import
  // ========================================

  return {
    success: true,
    summary: {
      imported: batch.length,
      flashcardsCreated: batch.length * 2,
      duplicatesSkipped: result.summary.duplicate,
      invalidSkipped: result.summary.invalid,
      destinations
    }
  }
}