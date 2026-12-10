import { CUSTOM_CONTENT_FOLDER_ID } from '../types/folder'
import type { FolderNode } from '../types/folder'
import type { BulkAssignmentRequest } from '../types/bulkFolderAssignment'

export const VOCABULARY_DRAG_TYPE = 'application/x-japanese-study-vocabulary'

export function vocabularyDropRequest(node: FolderNode | undefined, replace: boolean): BulkAssignmentRequest | null {
  if (!node) return null
  const fallback = node.type === 'root' && node.id === CUSTOM_CONTENT_FOLDER_ID
  if (!fallback && node.type !== 'custom' && node.type !== 'lesson') return null
  if (node.type === 'lesson' && (!node.courseId || !node.lessonId)) return null
  return {
    mode: replace || fallback ? 'replace' : 'add',
    destinations: {
      academicFolderId: node.type === 'lesson' ? node.id : null,
      customFolderIds: node.type === 'custom' ? [node.id] : []
    },
    conflictPolicy: 'replace'
  }
}
