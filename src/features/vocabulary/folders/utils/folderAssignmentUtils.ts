import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'

import type { FolderNode } from '../../../../shared/folders/types'
import type { FolderMembership } from '../types/folder'

import type {
  VocabularyWord,
  VocabularyInput
} from '../../types/vocab'

import type {
  VocabularyFolderAssignment
} from '../types/folderAssignment'

import {
  createEmptyAssignment
} from '../types/folderAssignment'

import { getLessonFolderId } from '../../../../shared/folders/tree'


// ========================================
// Validate folder assignments
// ========================================

export function normalizeAssignment(
  assignment: VocabularyFolderAssignment,
  nodes: FolderNode[]
): VocabularyFolderAssignment {

  const academicFolder = nodes.find(node =>
    node.id === assignment.academicFolderId &&
    node.type === 'lesson'
  )

  const customFolderIds = [
    ...new Set(
      assignment.customFolderIds.filter(id =>
        nodes.some(node =>
          node.id === id &&
          node.type === 'custom'
        )
      )
    )
  ]

  return {
    academicFolderId:
      academicFolder?.id ?? null,

    customFolderIds
  }
}


// ========================================
// Get a word's existing assignments
// ========================================

export function getVocabularyAssignment(
  word: VocabularyWord,
  nodes: FolderNode[],
  memberships: FolderMembership[]
): VocabularyFolderAssignment {

  const academicFolderId =
    word.course && word.lesson

      ? getLessonFolderId(
          word.course,
          word.lesson
        )

      : null

  const customFolderIds = memberships
    .filter(
      membership =>
        membership.wordId === word.id
    )
    .map(
      membership => membership.folderId
    )

  return normalizeAssignment(
    {
      academicFolderId,
      customFolderIds
    },
    nodes
  )
}


// ========================================
// Default assignment from current folder
// ========================================

export function getDefaultAssignment(
  folderId: string | null,
  nodes: FolderNode[]
): VocabularyFolderAssignment {

  const folder = nodes.find(
    node => node.id === folderId
  )

  if (!folder) {
    return createEmptyAssignment()
  }

  if (folder.type === 'lesson') {

    return {
      academicFolderId: folder.id,
      customFolderIds: []
    }
  }

  if (folder.type === 'custom') {

    return {
      academicFolderId: null,
      customFolderIds: [folder.id]
    }
  }

  return createEmptyAssignment()
}


// ========================================
// Apply academic metadata
// ========================================

export function applyFolderAssignment(
  input: VocabularyInput,
  assignment: VocabularyFolderAssignment,
  nodes: FolderNode[]
): VocabularyInput {

  const academicFolder = nodes.find(node =>
    node.id === assignment.academicFolderId &&
    node.type === 'lesson'
  )

  return {
    ...input,

    course:
      academicFolder?.courseId ?? '',

    lesson:
      academicFolder?.lessonId ?? ''
  }
}


// ========================================
// Get effective destination IDs
// ========================================

export function getAssignmentDestinations(
  assignment: VocabularyFolderAssignment,
  nodes: FolderNode[]
): string[] {

  const normalized =
    normalizeAssignment(assignment, nodes)

  const destinations = [

    ...(normalized.academicFolderId
      ? [normalized.academicFolderId]
      : []),

    ...normalized.customFolderIds

  ]

  return destinations.length > 0

    ? destinations

    : [CUSTOM_CONTENT_FOLDER_ID]
}