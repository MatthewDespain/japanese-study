import { createLocaleComparator } from '../../../../shared/library/sortKeys'
import { buildMembershipIndex } from '../../../../shared/folders/membership'
import { COURSES } from '../../../../shared/data/courses'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import type { FolderNode } from '../../../../shared/folders/types'
import type { FolderMembership } from '../types/folder'
import type { VocabularyWord } from '../../types/vocab'
import { getFolderPath, getLessonFolderId } from '../../../../shared/folders/tree'

export interface VocabularyFolderTag {
  id: string
  name: string
  path: string
  kind: 'academic' | 'custom' | 'fallback'
  courseOrder: number
  lessonOrder: number
}

const compareNaturalPath = createLocaleComparator('en', { numeric: true, sensitivity: 'base' })
const compareExactPath = createLocaleComparator('en')

const comparePath = (a: VocabularyFolderTag, b: VocabularyFolderTag) =>
  compareNaturalPath(a.path, b.path) ||
  compareExactPath(a.path, b.path) || a.id.localeCompare(b.id)

export function buildVocabularyFolderDisplay(
  words: readonly VocabularyWord[],
  nodes: FolderNode[],
  memberships: readonly FolderMembership[]
): Map<string, VocabularyFolderTag[]> {
  const tags = new Map<string, VocabularyFolderTag>()
  for (const node of nodes) {
    if (node.type !== 'lesson' && node.type !== 'custom' && node.id !== CUSTOM_CONTENT_FOLDER_ID) continue
    const courseOrder = COURSES.findIndex(course => course.id === node.courseId)
    const lessonOrder = COURSES[courseOrder]?.lessons.findIndex(lesson => lesson.id === node.lessonId) ?? -1
    tags.set(node.id, {
      id: node.id, name: node.name, path: getFolderPath(nodes, node.id),
      kind: node.type === 'lesson' ? 'academic' : node.type === 'custom' ? 'custom' : 'fallback',
      courseOrder, lessonOrder
    })
  }
  const customByWord = buildMembershipIndex(memberships, membership => membership.wordId,
    id => tags.get(id)?.kind === 'custom')
  const result = new Map<string, VocabularyFolderTag[]>()
  for (const word of words) {
    const academic = tags.get(getLessonFolderId(word.course, word.lesson))
    const custom = [...(customByWord.get(word.id) ?? [])].map(id => tags.get(id)!).sort(comparePath)
    const assigned = academic?.kind === 'academic' ? [academic, ...custom] : custom
    const fallback = tags.get(CUSTOM_CONTENT_FOLDER_ID)
    result.set(word.id, assigned.length ? assigned : fallback ? [fallback] : [])
  }
  return result
}

export function compareVocabularyFolders(a: readonly VocabularyFolderTag[], b: readonly VocabularyFolderTag[]): number {
  const rank = (tag?: VocabularyFolderTag) => tag?.kind === 'academic' ? 0 : tag?.kind === 'custom' ? 1 : 2
  const firstA = a[0], firstB = b[0]
  const order = rank(firstA) - rank(firstB)
  if (order) return order
  if (!firstA || !firstB) return Number(!firstA) - Number(!firstB)
  if (firstA.kind === 'academic') {
    return firstA.courseOrder - firstB.courseOrder || firstA.lessonOrder - firstB.lessonOrder
  }
  if (firstA.kind === 'custom') {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const comparison = comparePath(a[i], b[i])
      if (comparison) return comparison
    }
    return a.length - b.length
  }
  return 0
}
