import { COURSES } from '../data/courses'
import { USF_FOLDER_ID, CUSTOM_CONTENT_FOLDER_ID } from './types'
import type { CustomFolder, FolderNode, FolderSelectionState } from './types'

// ========================================
// Built-in folder IDs
// ========================================

export function getCourseFolderId(
  courseId: string
): string {
  return `course:${courseId}`
}

export function getLessonFolderId(
  courseId: string,
  lessonId: string
): string {
  return `lesson:${courseId}:${lessonId}`
}


// ========================================
// Generate built-in folders
// ========================================

export function createBuiltInFolders(): FolderNode[] {

  const nodes: FolderNode[] = [
    {
      id: USF_FOLDER_ID,
      name: 'USF Modern Japanese',
      type: 'root',
      parentId: null
    },
    {
      id: CUSTOM_CONTENT_FOLDER_ID,
      name: 'Custom Content',
      type: 'root',
      parentId: null
    }
  ]

  for (const course of COURSES) {

    const courseFolderId =
      getCourseFolderId(course.id)

    nodes.push({
      id: courseFolderId,
      name: course.label,
      type: 'course',
      parentId: USF_FOLDER_ID,
      courseId: course.id
    })

    for (const lesson of course.lessons) {

      nodes.push({
        id: getLessonFolderId(
          course.id,
          lesson.id
        ),

        name: lesson.label,
        type: 'lesson',
        parentId: courseFolderId,
        courseId: course.id,
        lessonId: lesson.id
      })

    }
  }

  return nodes
}


// ========================================
// Build the unified folder hierarchy
// ========================================

export function buildFolderNodes(
  customFolders: CustomFolder[],
  legacyRootId?: string
): FolderNode[] {

  const builtInFolders =
    createBuiltInFolders()

  const customNodes: FolderNode[] =
    customFolders.map(folder => ({
      id: folder.id,
      name: folder.name,
      type: 'custom',

      parentId:
        folder.parentId === null ||
        folder.parentId === legacyRootId
          ? CUSTOM_CONTENT_FOLDER_ID
          : folder.parentId
    }))

  return [
    ...builtInFolders,
    ...customNodes
  ]
}


// ========================================
// Retrieve direct child folders
// ========================================

export function getChildFolders(
  nodes: FolderNode[],
  parentId: string
): FolderNode[] {

  const children = nodes.filter(
    node => node.parentId === parentId
  )

  return children.sort((a, b) => {

    // Keep built-in folders before custom folders.
    if (
      a.type !== 'custom' &&
      b.type === 'custom'
    ) {
      return -1
    }

    if (
      a.type === 'custom' &&
      b.type !== 'custom'
    ) {
      return 1
    }

    // Preserve curriculum order.
    if (
      a.type !== 'custom' &&
      b.type !== 'custom'
    ) {
      return nodes.indexOf(a) - nodes.indexOf(b)
    }

    // Sort custom folders alphabetically.
    return a.name.localeCompare(
      b.name,
      undefined,
      {
        numeric: true,
        sensitivity: 'base'
      }
    )
  })
}


// ========================================
// Retrieve a folder and its descendants
// ========================================

export function getDescendantIds(
  nodes: FolderNode[],
  folderId: string
): string[] {

  if (!nodes.some(node => node.id === folderId)) {
    return []
  }

  const visited = new Set<string>()

  function visit(id: string) {

    if (visited.has(id)) {
      return
    }

    visited.add(id)

    for (const child of nodes) {

      if (child.parentId === id) {
        visit(child.id)
      }

    }
  }

  visit(folderId)

  return [...visited]
}


// ========================================
// Retrieve ancestor folders
// ========================================

export function getAncestorIds(
  nodes: FolderNode[],
  folderId: string
): string[] {

  const ancestors: string[] = []
  const visited = new Set<string>([folderId])

  let current = nodes.find(
    node => node.id === folderId
  )

  while (
    current?.parentId &&
    !visited.has(current.parentId)
  ) {

    const parent = nodes.find(
      node => node.id === current?.parentId
    )

    if (!parent) {
      break
    }

    visited.add(parent.id)
    ancestors.unshift(parent.id)

    current = parent
  }

  return ancestors
}


// ========================================
// Generate a folder path
// ========================================

export function getFolderPath(
  nodes: FolderNode[],
  folderId: string
): string {

  const folder = nodes.find(
    node => node.id === folderId
  )

  if (!folder) {
    return ''
  }

  const pathIds = [
    ...getAncestorIds(nodes, folderId),
    folderId
  ]

  return pathIds
    .map(id =>
      nodes.find(node => node.id === id)?.name
    )
    .filter(Boolean)
    .join(' / ')
}


// ========================================
// Validate folder movement
// ========================================

export function canMoveFolder(
  nodes: FolderNode[],
  folderId: string,
  newParentId: string
): boolean {

  const folder = nodes.find(
    node => node.id === folderId
  )

  const newParent = nodes.find(
    node => node.id === newParentId
  )

  if (!folder || !newParent) {
    return false
  }

  // Built-in folders cannot be moved.
  if (folder.type !== 'custom') {
    return false
  }

  // A folder cannot contain itself.
  if (folderId === newParentId) {
    return false
  }

  // A folder cannot move into a descendant.
  const descendants = getDescendantIds(
    nodes,
    folderId
  )

  return !descendants.includes(newParentId)
}



// ========================================
// Determine checkbox selection state
// ========================================

export function getFolderSelectionState(
  nodes: FolderNode[],
  folderId: string,
  selectedIds: string[]
): FolderSelectionState {

  const descendants = getDescendantIds(
    nodes,
    folderId
  )

  if (descendants.length === 0) {
    return 'unchecked'
  }

  const selected = new Set(selectedIds)

  const selectedCount = descendants.filter(
    id => selected.has(id)
  ).length

  if (selectedCount === 0) {
    return 'unchecked'
  }

  if (selectedCount === descendants.length) {
    return 'checked'
  }

  return 'indeterminate'
}


// ========================================
// Toggle a folder and all its descendants
// ========================================

export function toggleFolderSelection(
  nodes: FolderNode[],
  folderId: string,
  selectedIds: string[]
): string[] {

  const descendants = getDescendantIds(
    nodes,
    folderId
  )

  const state = getFolderSelectionState(
    nodes,
    folderId,
    selectedIds
  )

  const updated = new Set(selectedIds)

  for (const id of descendants) {

    if (state === 'checked') {
      updated.delete(id)
    } else {
      updated.add(id)
    }

  }

  return [...updated]
}
