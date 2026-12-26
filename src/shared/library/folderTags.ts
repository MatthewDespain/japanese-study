import type { FolderNode } from '../folders/types'
import { CUSTOM_CONTENT_FOLDER_ID } from '../folders/types'
import { getFolderPath } from '../folders/tree'
import { COURSES } from '../data/courses'
import { createLocaleComparator } from './sortKeys'

export interface LibraryFolderTag {
  id: string
  name: string
  path: string
  kind: 'academic' | 'custom' | 'fallback'
}

export interface OrderedLibraryFolderTag extends LibraryFolderTag {
  courseOrder: number
  lessonOrder: number
}

const natural = createLocaleComparator('en', { numeric: true, sensitivity: 'base' })
const exact = createLocaleComparator('en')
const rank = (tag?: LibraryFolderTag) => tag?.kind === 'academic' ? 0 : tag?.kind === 'custom' ? 1 : 2
const comparePath = (a: LibraryFolderTag, b: LibraryFolderTag) => natural(a.path,b.path) || exact(a.path,b.path) || a.id.localeCompare(b.id)

/** Vocabulary-compatible folder order: academic, custom paths, fallback. */
export function compareLibraryFolders(a: readonly OrderedLibraryFolderTag[], b: readonly OrderedLibraryFolderTag[]): number {
  const firstA = a[0], firstB = b[0]
  const order = rank(firstA) - rank(firstB)
  if (order) return order
  if (!firstA || !firstB) return Number(!firstA) - Number(!firstB)
  if (firstA.kind === 'academic') return firstA.courseOrder - firstB.courseOrder || firstA.lessonOrder - firstB.lessonOrder
  if (firstA.kind === 'custom') {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const comparison = comparePath(a[i], b[i])
      if (comparison) return comparison
    }
    return a.length - b.length
  }
  return 0
}

/** Build labels once per folder snapshot, indexed by effective membership ID. */
export function buildLibraryFolderTags(nodes: FolderNode[], effective: ReadonlyMap<string, readonly string[]>) {
  const catalog = new Map(nodes.map(node => {
    const course = COURSES.findIndex(c => c.id === node.courseId)
    const lesson = COURSES[course]?.lessons.findIndex(l => l.id === node.lessonId) ?? -1
    const kind: LibraryFolderTag['kind'] = node.type === 'lesson' ? 'academic' : node.id === CUSTOM_CONTENT_FOLDER_ID ? 'fallback' : 'custom'
    return [node.id, { id: node.id, name: node.name, path: getFolderPath(nodes, node.id), kind, courseOrder: course, lessonOrder: lesson }] as const
  }))
  return new Map([...effective].map(([entryId, ids]) => [
    entryId, [...new Set(ids)].flatMap(id => { const tag = catalog.get(id); return tag ? [tag] : [] })
      .sort((a,b) => rank(a) - rank(b) ||
        (a.kind === 'academic' ? a.courseOrder - b.courseOrder || a.lessonOrder - b.lessonOrder : 0) ||
        comparePath(a,b))
  ]))
}
