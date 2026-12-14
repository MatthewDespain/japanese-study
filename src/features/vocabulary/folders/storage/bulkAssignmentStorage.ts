import type { VocabularyData } from '../../types/vocab'
import type { FolderData } from '../types/folder'
import type { AcademicAssignmentUpdate, CustomMembershipUpdate } from '../types/bulkFolderAssignment'
import { isValidCourseLesson } from '../../../../shared/data/courses'

export function sameFolderIds(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a)
  const right = new Set(b)
  return left.size === right.size && [...left].every(id => right.has(id))
}

function indexUpdates<T extends { wordId: string }>(updates: readonly T[]): Map<string, T> {
  const result = new Map<string, T>()
  for (const update of updates) {
    if (!update.wordId.trim() || result.has(update.wordId)) {
      throw new Error('Invalid or duplicate vocabulary ID in batch.')
    }
    result.set(update.wordId, update)
  }
  return result
}

// Pure storage preparation. Never mutates input or writes to localStorage.
export function applyAcademicAssignmentBatch(
  data: VocabularyData,
  updates: readonly AcademicAssignmentUpdate[],
  now = Date.now()
): VocabularyData {
  if (!updates.length) return data
  const byId = indexUpdates(updates)
  const words = new Map(data.words.map(word => [word.id, word]))
  for (const update of updates) {
    const word = words.get(update.wordId)
    if (!word || word.course !== update.beforeCourse || word.lesson !== update.beforeLesson) {
      throw new Error('Vocabulary assignments changed. Review the operation again.')
    }
    if ((update.course !== '' || update.lesson !== '') && !isValidCourseLesson(update.course, update.lesson)) {
      throw new Error('Invalid academic lesson assignment.')
    }
  }
  return {
    ...data,
    words: data.words.map(word => {
      const update = byId.get(word.id)
      return update ? { ...word, course: update.course, lesson: update.lesson, updatedAt: now } : word
    })
  }
}

export function applyCustomMembershipBatch(
  data: FolderData,
  updates: readonly CustomMembershipUpdate[]
): FolderData {
  if (!updates.length) return data
  const byId = indexUpdates(updates)
  const validFolders = new Set(data.folders.map(folder => folder.id))
  const current = new Map<string, string[]>()
  for (const membership of data.memberships) {
    if (!byId.has(membership.wordId)) continue
    const ids = current.get(membership.wordId) ?? []
    ids.push(membership.folderId)
    current.set(membership.wordId, ids)
  }
  const changed = new Map<string, string[]>()
  for (const update of updates) {
    const before = current.get(update.wordId) ?? []
    if (!sameFolderIds(before, update.beforeFolderIds)) {
      throw new Error('Custom memberships changed. Review the operation again.')
    }
    const next = [...new Set(update.folderIds)]
    if (next.some(id => !validFolders.has(id))) {
      throw new Error('One or more custom folders no longer exist.')
    }
    if (!sameFolderIds(before, next) || before.length !== next.length) {
      changed.set(update.wordId, next)
    }
  }
  if (!changed.size) return data
  return {
    ...data,
    memberships: [
      ...data.memberships.filter(membership => !changed.has(membership.wordId)),
      ...[...changed].flatMap(([wordId, ids]) => ids.map(folderId => ({ wordId, folderId })))
    ]
  }
}
