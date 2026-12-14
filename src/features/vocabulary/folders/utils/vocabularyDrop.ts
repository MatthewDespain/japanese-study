import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import type { FolderNode } from '../../../../shared/folders/types'
import type { BulkAssignmentRequest } from '../types/bulkFolderAssignment'

export const VOCABULARY_DRAG_TYPE = 'application/x-japanese-study-vocabulary'

export function vocabularyDropRequest(node: FolderNode | undefined): BulkAssignmentRequest | null {
  if (!node) return null
  const fallback = node.type === 'root' && node.id === CUSTOM_CONTENT_FOLDER_ID
  if (!fallback && node.type !== 'custom' && node.type !== 'lesson') return null
  if (node.type === 'lesson' && (!node.courseId || !node.lessonId)) return null
  return {
    mode: fallback ? 'replace' : 'add',
    destinations: {
      academicFolderId: node.type === 'lesson' ? node.id : null,
      customFolderIds: node.type === 'custom' ? [node.id] : []
    },
    conflictPolicy: 'replace'
  }
}
