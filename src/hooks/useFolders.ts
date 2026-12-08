
import { useRef, useState } from 'react'

import {
  CUSTOM_CONTENT_FOLDER_ID
} from '../types/folder'

import type {
  FolderData,
  VocabularyFolder
} from '../types/folder'

import type {
  VocabularyWord
} from '../types/vocab'

import {
  createEmptyFolderData,
  loadFolders,
  saveFolders
} from '../utils/folderStorage'

import {
  buildFolderNodes,
  getChildFolders,
  getDescendantIds,
  getAncestorIds,
  getFolderPath,
  canMoveFolder,
  getWordFolderIds,
  getDirectFolderWords,
  getFolderWords,
  getSelectedFolderWords,
  getFolderSelectionState,
  toggleFolderSelection
} from '../utils/folderUtils'


// ========================================
// Folder management hook
// ========================================

export function useFolders() {

  const [initial] = useState(() => {

    try {
      return {
        data: loadFolders(),
        error: ''
      }
    } catch {
      return {
        data: createEmptyFolderData(),
        error: 'Unable to load saved folders.'
      }
    }

  })

  const [data, setData] =
    useState<FolderData>(initial.data)

  const [error, setError] =
    useState(initial.error)

  // Maintain the latest committed data.
  const dataRef = useRef(initial.data)

  const nodes = buildFolderNodes(
    data.folders
  )


// ========================================
// Storage operations
// ========================================

  function commitData(
    next: FolderData
  ): boolean {

    if (initial.error) {
      return false
    }

    try {

      saveFolders(next)

      dataRef.current = next

      setData(next)
      setError('')

      return true

    } catch {

      setError(
        'Unable to save folder changes.'
      )

      return false
    }
  }

  function fail(message: string): false {
    setError(message)
    return false
  }


// ========================================
// Folder name validation
// ========================================

  function isDuplicateName(
    name: string,
    parentId: string,
    excludedId?: string
  ): boolean {

    const currentNodes = buildFolderNodes(
      dataRef.current.folders
    )

    const normalized = name
      .normalize('NFKC')
      .trim()
      .toLowerCase()

    return currentNodes.some(node =>
      node.id !== excludedId &&
      node.parentId === parentId &&
      node.name
        .normalize('NFKC')
        .trim()
        .toLowerCase() === normalized
    )
  }


// ========================================
// Create folder
// ========================================

  function createFolder(
    name: string,
    parentId: string | null =
      CUSTOM_CONTENT_FOLDER_ID
  ): boolean {

    const current = dataRef.current

    const currentNodes = buildFolderNodes(
      current.folders
    )

    const cleaned = name.trim()

    const targetParentId =
      parentId ?? CUSTOM_CONTENT_FOLDER_ID

    if (!cleaned) {
      return fail('Enter a folder name.')
    }

    if (
      !currentNodes.some(
        node => node.id === targetParentId
      )
    ) {
      return fail(
        'The parent folder does not exist.'
      )
    }

    if (
      isDuplicateName(
        cleaned,
        targetParentId
      )
    ) {
      return fail(
        'A folder with this name already exists.'
      )
    }

    const now = Date.now()

    const folder: VocabularyFolder = {
      id: crypto.randomUUID(),
      name: cleaned,
      parentId: targetParentId,
      createdAt: now,
      updatedAt: now
    }

    return commitData({
      ...current,
      folders: [
        ...current.folders,
        folder
      ]
    })
  }


// ========================================
// Rename folder
// ========================================

  function renameFolder(
    folderId: string,
    name: string
  ): boolean {

    const current = dataRef.current

    const folder = current.folders.find(
      item => item.id === folderId
    )

    if (!folder) {
      return fail(
        'Built-in folders cannot be renamed.'
      )
    }

    const cleaned = name.trim()

    if (!cleaned) {
      return fail('Enter a folder name.')
    }

    if (
      isDuplicateName(
        cleaned,
        folder.parentId ?? CUSTOM_CONTENT_FOLDER_ID,
        folderId
      )
    ) {
      return fail(
        'A folder with this name already exists.'
      )
    }

    return commitData({
      ...current,

      folders: current.folders.map(item =>
        item.id === folderId
          ? {
              ...item,
              name: cleaned,
              updatedAt: Date.now()
            }
          : item
      )
    })
  }


// ========================================
// Move folder
// ========================================

  function moveFolder(
    folderId: string,
    newParentId: string | null
  ): boolean {

    const current = dataRef.current

    const currentNodes = buildFolderNodes(
      current.folders
    )

    const targetParentId =
      newParentId ?? CUSTOM_CONTENT_FOLDER_ID

    const folder = current.folders.find(
      item => item.id === folderId
    )

    if (!folder) {
      return fail(
        'Built-in folders cannot be moved.'
      )
    }

    if (
      !canMoveFolder(
        currentNodes,
        folderId,
        targetParentId
      )
    ) {
      return fail(
        'This folder cannot be moved to that location.'
      )
    }

    if (
      isDuplicateName(
        folder.name,
        targetParentId,
        folderId
      )
    ) {
      return fail(
        'A folder with this name already exists ' +
        'in the destination.'
      )
    }

    return commitData({
      ...current,

      folders: current.folders.map(item =>
        item.id === folderId
          ? {
              ...item,
              parentId: targetParentId,
              updatedAt: Date.now()
            }
          : item
      )
    })
  }


// ========================================
// Delete folder
// ========================================

  function deleteFolder(
    folderId: string
  ): boolean {

    const current = dataRef.current

    const currentNodes = buildFolderNodes(
      current.folders
    )

    const folder = current.folders.find(
      item => item.id === folderId
    )

    if (!folder) {
      return fail(
        'Built-in folders cannot be deleted.'
      )
    }

    const deletedIds = new Set(
      getDescendantIds(
        currentNodes,
        folderId
      )
    )

    return commitData({
      ...current,

      folders: current.folders.filter(
        item => !deletedIds.has(item.id)
      ),

      memberships: current.memberships.filter(
        membership =>
          !deletedIds.has(membership.folderId)
      )
    })
  }


// ========================================
// Retrieve custom folder memberships
// ========================================

  function getCustomWordFolderIds(
    wordId: string
  ): string[] {

    return dataRef.current.memberships
      .filter(item => item.wordId === wordId)
      .map(item => item.folderId)
  }


// ========================================
// Assign vocabulary to a custom folder
// ========================================

  function assignWordToFolder(
    wordId: string,
    folderId: string
  ): boolean {

    const current = dataRef.current

    if (
      !current.folders.some(
        folder => folder.id === folderId
      )
    ) {
      return fail(
        'Select a valid custom folder.'
      )
    }

    const exists = current.memberships.some(
      item =>
        item.wordId === wordId &&
        item.folderId === folderId
    )

    if (exists) {
      return true
    }

    return commitData({
      ...current,

      memberships: [
        ...current.memberships,
        {
          wordId,
          folderId
        }
      ]
    })
  }


// ========================================
// Remove vocabulary from a custom folder
// ========================================

  function removeWordFromFolder(
    wordId: string,
    folderId: string
  ): boolean {

    const current = dataRef.current

    return commitData({
      ...current,

      memberships: current.memberships.filter(
        item =>
          !(
            item.wordId === wordId &&
            item.folderId === folderId
          )
      )
    })
  }


// ========================================
// Toggle folder membership
// ========================================

  function toggleMembership(
    wordId: string,
    folderId: string
  ): boolean {

    const exists =
      getCustomWordFolderIds(wordId)
        .includes(folderId)

    return exists
      ? removeWordFromFolder(
          wordId,
          folderId
        )
      : assignWordToFolder(
          wordId,
          folderId
        )
  }


// ========================================
// Replace all custom folder memberships
// ========================================

  function setWordFolders(
    wordId: string,
    folderIds: string[]
  ): boolean {

    const current = dataRef.current

    const uniqueIds = [...new Set(folderIds)]

    const valid = uniqueIds.every(id =>
      current.folders.some(
        folder => folder.id === id
      )
    )

    if (!valid) {
      return fail(
        'One or more selected folders are invalid.'
      )
    }

    return commitData({
      ...current,

      memberships: [
        ...current.memberships.filter(
          item => item.wordId !== wordId
        ),

        ...uniqueIds.map(folderId => ({
          wordId,
          folderId
        }))
      ]
    })
  }


// ========================================
// Remove all custom memberships for a word
// ========================================

  function removeWordMemberships(
    wordId: string
  ): boolean {

    return setWordFolders(wordId, [])
  }


// ========================================
// Legacy folder word retrieval
// ========================================

  function getFolderWordIds(
    folderId: string
  ): string[] {

    const descendants = new Set(
      getDescendantIds(
        nodes,
        folderId
      )
    )

    return [
      ...new Set(
        data.memberships
          .filter(item =>
            descendants.has(item.folderId)
          )
          .map(item => item.wordId)
      )
    ]
  }


// ========================================
// Hook interface
// ========================================

  return {

    // Persistent custom folders.
    folders: data.folders,

    // Unified Main, course, lesson,
    // and custom folder nodes.
    nodes,

    memberships: data.memberships,
    error,

    // Folder management.
    createFolder,
    renameFolder,
    moveFolder,
    deleteFolder,

    // Membership management.
    assignWordToFolder,
    removeWordFromFolder,
    toggleMembership,
    setWordFolders,
    removeWordMemberships,

    // Legacy compatibility.
    getFolderWordIds,
    getWordFolderIds: getCustomWordFolderIds,

    // Hierarchy traversal.
    getChildFolders: (parentId: string) =>
      getChildFolders(nodes, parentId),

    getDescendantIds: (folderId: string) =>
      getDescendantIds(nodes, folderId),

    getAncestorIds: (folderId: string) =>
      getAncestorIds(nodes, folderId),

    getFolderPath: (folderId: string) =>
      getFolderPath(nodes, folderId),

    canMoveFolder: (
      folderId: string,
      parentId: string
    ) =>
      canMoveFolder(
        nodes,
        folderId,
        parentId
      ),

    // Unified vocabulary retrieval.
    getWordLocations: (word: VocabularyWord) =>
      getWordFolderIds(
        word,
        nodes,
        data.memberships
      ),

    getDirectFolderWords: (
      folderId: string,
      words: VocabularyWord[]
    ) =>
      getDirectFolderWords(
        folderId,
        nodes,
        words,
        data.memberships
      ),

    getFolderWords: (
      folderId: string,
      words: VocabularyWord[]
    ) =>
      getFolderWords(
        folderId,
        nodes,
        words,
        data.memberships
      ),

    getSelectedFolderWords: (
      selectedIds: string[],
      words: VocabularyWord[]
    ) =>
      getSelectedFolderWords(
        selectedIds,
        nodes,
        words,
        data.memberships
      ),

    // Checkbox selection.
    getFolderSelectionState: (
      folderId: string,
      selectedIds: string[]
    ) =>
      getFolderSelectionState(
        nodes,
        folderId,
        selectedIds
      ),

    toggleFolderSelection: (
      folderId: string,
      selectedIds: string[]
    ) =>
      toggleFolderSelection(
        nodes,
        folderId,
        selectedIds
      )
  }
}
