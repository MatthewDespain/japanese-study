
import {
  USF_FOLDER_ID,
  CUSTOM_CONTENT_FOLDER_ID
} from '../types/folder'

import type {
  FolderData
} from '../types/folder'

import {
  buildFolderNodes,
  getAncestorIds
} from './folderUtils'


// ========================================
// Storage configuration
// ========================================

const STORAGE_KEY =
  'japanese-study-folders-v1'

const STORAGE_VERSION = 3


// ========================================
// Empty folder data
// ========================================

export function createEmptyFolderData(): FolderData {

  return {
    version: STORAGE_VERSION,
    folders: [],
    memberships: []
  }
}


// ========================================
// Migrate and validate folder data
// ========================================

export function migrateFolderData(
  data: FolderData
): FolderData {

  if (
    !data ||
    !Array.isArray(data.folders) ||
    !Array.isArray(data.memberships)
  ) {
    throw new Error('Invalid folder data.')
  }

  if (
    data.version !== 1 &&
    data.version !== 2 &&
    data.version !== STORAGE_VERSION
  ) {
    throw new Error(
      'Unsupported folder storage version.'
    )
  }


  // ========================================
  // Validate custom folder records
  // ========================================

  const usedIds = new Set(
    buildFolderNodes([]).map(node => node.id)
  )

  // Reserve the legacy root ID.
  usedIds.add('main')

  for (const folder of data.folders) {

    if (
      !folder ||
      typeof folder.id !== 'string' ||
      !folder.id ||
      usedIds.has(folder.id) ||
      typeof folder.name !== 'string' ||
      !folder.name.trim() ||
      (
        folder.parentId !== null &&
        typeof folder.parentId !== 'string'
      )
    ) {
      throw new Error('Invalid custom folder.')
    }

    usedIds.add(folder.id)
  }


  // ========================================
  // Migrate legacy root folders
  // ========================================

  let folders = data.folders.map(folder => ({

    ...folder,

    parentId:
      folder.parentId === null ||
      folder.parentId === 'main'
        ? CUSTOM_CONTENT_FOLDER_ID
        : folder.parentId

  }))


  // ========================================
  // Validate the dual-root hierarchy
  // ========================================

  const nodes = buildFolderNodes(folders)

  const validIds = new Set(
    nodes.map(node => node.id)
  )

  folders = folders.map(folder => {

    const ancestors = getAncestorIds(
      nodes,
      folder.id
    )

    const validParent =
      validIds.has(folder.parentId)

    const connectedToRoot =
      ancestors.includes(USF_FOLDER_ID) ||
      ancestors.includes(
        CUSTOM_CONTENT_FOLDER_ID
      )

    // Recover orphaned or circular folders
    // by moving them to Custom Content.

    if (
      !validParent ||
      !connectedToRoot
    ) {
      return {
        ...folder,
        parentId: CUSTOM_CONTENT_FOLDER_ID
      }
    }

    return folder
  })


  // ========================================
  // Validate folder memberships
  // ========================================

  const customIds = new Set(
    folders.map(folder => folder.id)
  )

  const seenMemberships = new Set<string>()

  const memberships = data.memberships.filter(
    membership => {

      if (
        !membership ||
        typeof membership.wordId !== 'string' ||
        !membership.wordId ||
        !customIds.has(membership.folderId)
      ) {
        return false
      }

      const key = JSON.stringify([
        membership.folderId,
        membership.wordId
      ])

      if (seenMemberships.has(key)) {
        return false
      }

      seenMemberships.add(key)

      return true
    }
  )


  // ========================================
  // Return migrated data
  // ========================================

  return {
    version: STORAGE_VERSION,
    folders,
    memberships
  }
}


// ========================================
// Load folder data
// ========================================

export function loadFolders(): FolderData {

  const stored =
    localStorage.getItem(STORAGE_KEY)

  if (!stored) {
    return createEmptyFolderData()
  }

  const data =
    JSON.parse(stored) as FolderData

  return migrateFolderData(data)
}


// ========================================
// Save folder data
// ========================================

export function saveFolders(
  data: FolderData
): void {

  localStorage.setItem(
    STORAGE_KEY,

    JSON.stringify({
      ...data,
      version: STORAGE_VERSION
    })
  )
}
