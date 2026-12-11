import { applyBulkFolderMove } from '../utils/bulkFolderMove'
import { useRef, useState } from 'react'
import type { CustomMembershipUpdate } from '../types/bulkFolderAssignment'
import { applyCustomMembershipBatch } from '../utils/bulkAssignmentStorage'

import type {
  VocabularyWord
} from '../types/vocab'

import type {
  VocabularyFolder,
  FolderData
} from '../types/folder'

import {
  CUSTOM_CONTENT_FOLDER_ID
} from '../types/folder'

import {
  loadFolders,
  saveFolders,
  createEmptyFolderData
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

  // ========================================
  // Initialize folder storage
  // ========================================

  const [initialState] = useState(() => {
    try {
      return {
        data: loadFolders(),
        error: ''
      }
    } catch (error) {
      return {
        data: createEmptyFolderData(),
        error:
          error instanceof Error
            ? error.message
            : 'Unable to load folder data.'
      }
    }
  })

  const [data, setData] =
    useState<FolderData>(initialState.data)

  const [error, setError] =
    useState(initialState.error)

  const dataRef = useRef(data)

  const nodes = buildFolderNodes(data.folders)


  // ========================================
  // Save folder data
  // ========================================

  function commitData(
    nextData: FolderData
  ): boolean {

    if (initialState.error) {
      setError(
        'Folder changes cannot be saved because ' +
        'the original folder data failed to load.'
      )

      return false
    }

    try {

      saveFolders(nextData)

      dataRef.current = nextData

      setData(nextData)
      setError('')

      return true

    } catch (error) {

      setError(
        error instanceof Error
          ? error.message
          : 'Unable to save folder data.'
      )

      return false

    }
  }


  // ========================================
  // Normalize folder names
  // ========================================

  function normalizeFolderName(
    name: string
  ): string {

    return name
      .normalize('NFKC')
      .trim()
      .toLowerCase()

  }


  // ========================================
  // Check for duplicate sibling names
  // ========================================

  function hasDuplicateFolderName(
    name: string,
    parentId: string | null,
    excludedId?: string
  ): boolean {

    const currentNodes = buildFolderNodes(
      dataRef.current.folders
    )

    const normalizedName =
      normalizeFolderName(name)

    return currentNodes.some(node =>

      node.id !== excludedId &&

      node.parentId === parentId &&

      normalizeFolderName(node.name) ===
        normalizedName

    )
  }


  // ========================================
  // Create a custom folder
  // ========================================

  function createFolder(
    name: string,
    parentId: string = CUSTOM_CONTENT_FOLDER_ID
  ): boolean {

    const currentData = dataRef.current

    const currentNodes = buildFolderNodes(
      currentData.folders
    )

    const cleanedName = name.trim()

    if (!cleanedName) {
      setError('Folder name is required.')
      return false
    }

    if (
      !currentNodes.some(
        node => node.id === parentId
      )
    ) {
      setError('The destination folder does not exist.')
      return false
    }

    if (
      hasDuplicateFolderName(
        cleanedName,
        parentId
      )
    ) {
      setError(
        'A folder with this name already exists ' +
        'in the selected location.'
      )

      return false
    }

    const now = Date.now()

    const folder: VocabularyFolder = {
      id: crypto.randomUUID(),

      name: cleanedName,

      parentId,

      createdAt: now,

      updatedAt: now
    }

    const saved = commitData({
      ...currentData,

      folders: [
        ...currentData.folders,
        folder
      ]
    })

    return saved
  }


  // ========================================
  // Rename a custom folder
  // ========================================

  function renameFolder(
    folderId: string,
    name: string
  ): boolean {

    const currentData = dataRef.current

    const folder = currentData.folders.find(
      item => item.id === folderId
    )

    if (!folder) {
      setError(
        'Only custom folders can be renamed.'
      )

      return false
    }

    const cleanedName = name.trim()

    if (!cleanedName) {
      setError('Folder name is required.')
      return false
    }

    if (
      hasDuplicateFolderName(
        cleanedName,
        folder.parentId,
        folderId
      )
    ) {
      setError(
        'A folder with this name already exists ' +
        'in the selected location.'
      )

      return false
    }

    if (folder.name === cleanedName) {
      return true
    }

    return commitData({
      ...currentData,

      folders: currentData.folders.map(item =>

        item.id === folderId

          ? {
              ...item,

              name: cleanedName,

              updatedAt: Date.now()
            }

          : item

      )
    })
  }


  // ========================================
  // Move a custom folder
  // ========================================

  function moveFolders(ids: readonly string[], targetId: string): boolean {
    if (initialState.error || error) return false
    try {
      const current = dataRef.current
      const next = applyBulkFolderMove(current, ids, targetId, Date.now())
      return next === current || commitData(next)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Invalid folder movement.')
      return false
    }
  }

  function moveFolder(
    folderId: string,
    newParentId: string
  ): boolean {

    const currentData = dataRef.current

    const currentNodes = buildFolderNodes(
      currentData.folders
    )

    const folder = currentData.folders.find(
      item => item.id === folderId
    )

    if (!folder) {
      setError(
        'Only custom folders can be moved.'
      )

      return false
    }

    if (folder.parentId === newParentId) {
      return true
    }

    if (
      !canMoveFolder(
        currentNodes,
        folderId,
        newParentId
      )
    ) {
      setError(
        'The folder cannot be moved to this destination.'
      )

      return false
    }

    if (
      hasDuplicateFolderName(
        folder.name,
        newParentId,
        folderId
      )
    ) {
      setError(
        'A folder with this name already exists ' +
        'in the destination.'
      )

      return false
    }

    return commitData({
      ...currentData,

      folders: currentData.folders.map(item =>

        item.id === folderId

          ? {
              ...item,

              parentId: newParentId,

              updatedAt: Date.now()
            }

          : item

      )
    })
  }


  // ========================================
  // Delete a custom folder and descendants
  // ========================================

  function deleteFolders(folderIds: readonly string[]): boolean {
    if (initialState.error || error) return false
    const currentData = dataRef.current
    const currentNodes = buildFolderNodes(currentData.folders)
    const ids = [...new Set(folderIds)]
    if (!ids.length) return true
    if (ids.some(id => !currentData.folders.some(folder => folder.id === id))) {
      setError('Only existing custom folders can be deleted.')
      return false
    }
    const deletedFolderIds = new Set(ids.flatMap(id => getDescendantIds(currentNodes, id)))
    return commitData({
      ...currentData,
      folders: currentData.folders.filter(item => !deletedFolderIds.has(item.id)),
      memberships: currentData.memberships.filter(item => !deletedFolderIds.has(item.folderId))
    })
  }

  function deleteFolder(folderId: string): boolean {
    return deleteFolders([folderId])
  }


  // ========================================
  // Assign a word to a custom folder
  // ========================================

  function assignWordToFolder(
    wordId: string,
    folderId: string
  ): boolean {

    const currentData = dataRef.current

    const folderExists = currentData.folders.some(
      folder => folder.id === folderId
    )

    if (!folderExists) {
      setError(
        'The selected custom folder does not exist.'
      )

      return false
    }

    const alreadyAssigned =
      currentData.memberships.some(
        membership =>
          membership.wordId === wordId &&
          membership.folderId === folderId
      )

    if (alreadyAssigned) {
      return true
    }

    return commitData({
      ...currentData,

      memberships: [
        ...currentData.memberships,

        {
          wordId,
          folderId
        }
      ]
    })
  }


  // ========================================
  // Remove a word from a custom folder
  // ========================================

  function removeWordFromFolder(
    wordId: string,
    folderId: string
  ): boolean {

    const currentData = dataRef.current

    const remainingMemberships =
      currentData.memberships.filter(
        membership =>

          !(
            membership.wordId === wordId &&
            membership.folderId === folderId
          )

      )

    if (
      remainingMemberships.length ===
      currentData.memberships.length
    ) {
      return true
    }

    return commitData({
      ...currentData,

      memberships: remainingMemberships
    })
  }


  // ========================================
  // Toggle individual folder membership
  // ========================================

  function toggleMembership(
    wordId: string,
    folderId: string
  ): boolean {

    const currentData = dataRef.current

    const assigned = currentData.memberships.some(
      membership =>
        membership.wordId === wordId &&
        membership.folderId === folderId
    )

    return assigned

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
  // Replace a word's custom assignments
  // ========================================

  function setWordFolders(
    wordId: string,
    folderIds: string[]
  ): boolean {

    const currentData = dataRef.current

    const uniqueFolderIds = [
      ...new Set(folderIds)
    ]

    const validFolderIds = new Set(
      currentData.folders.map(
        folder => folder.id
      )
    )

    if (
      uniqueFolderIds.some(
        id => !validFolderIds.has(id)
      )
    ) {
      setError(
        'One or more selected custom folders ' +
        'do not exist.'
      )

      return false
    }

    const previousFolderIds =
      currentData.memberships

        .filter(
          membership =>
            membership.wordId === wordId
        )

        .map(
          membership =>
            membership.folderId
        )

    const unchanged =

      previousFolderIds.length ===
        uniqueFolderIds.length &&

      previousFolderIds.every(
        id => uniqueFolderIds.includes(id)
      )

    if (unchanged) {
      return true
    }

    const remainingMemberships =
      currentData.memberships.filter(
        membership =>
          membership.wordId !== wordId
      )

    const newMemberships =
      uniqueFolderIds.map(folderId => ({
        wordId,
        folderId
      }))

    return commitData({
      ...currentData,

      memberships: [
        ...remainingMemberships,
        ...newMemberships
      ]
    })
  }


  // ========================================
  // Remove all memberships for one word
  // ========================================

  function removeWordMemberships(
    wordId: string
  ): boolean {

    return removeImportedWordMemberships([
      wordId
    ])

  }


  // ========================================
  // NEW: Assign imported vocabulary
  // to multiple custom folders
  // ========================================

  function assignImportedWords(
    wordIds: string[],
    folderIds: string[]
  ): boolean {

    const currentData = dataRef.current

    const uniqueWordIds = [
      ...new Set(wordIds)
    ]

    const uniqueFolderIds = [
      ...new Set(folderIds)
    ]

    // Nothing to assign.

    if (uniqueWordIds.length === 0) {
      return true
    }

    // Reject duplicate or empty vocabulary IDs.

    if (
      uniqueWordIds.length !== wordIds.length ||

      uniqueWordIds.some(
        id => !id.trim()
      )
    ) {
      setError(
        'The import contains invalid vocabulary IDs.'
      )

      return false
    }

    // Only custom folders can receive
    // explicit folder memberships.

    const validFolderIds = new Set(
      currentData.folders.map(
        folder => folder.id
      )
    )

    if (
      uniqueFolderIds.some(
        id => !validFolderIds.has(id)
      )
    ) {
      setError(
        'One or more import destination folders ' +
        'do not exist.'
      )

      return false
    }

    // Prevent imported IDs from colliding
    // with existing folder memberships.

    const importedIdSet = new Set(
      uniqueWordIds
    )

    if (
      currentData.memberships.some(
        membership =>
          importedIdSet.has(
            membership.wordId
          )
      )
    ) {
      setError(
        'One or more imported vocabulary IDs ' +
        'already have folder memberships.'
      )

      return false
    }

    // No custom memberships are needed
    // for academic-only or default assignments.

    if (uniqueFolderIds.length === 0) {
      return true
    }

    // Generate every word-folder combination.

    const newMemberships =
      uniqueWordIds.flatMap(wordId =>

        uniqueFolderIds.map(folderId => ({
          wordId,
          folderId
        }))

      )

    // Save the entire membership batch.

    return commitData({
      ...currentData,

      memberships: [
        ...currentData.memberships,
        ...newMemberships
      ]
    })
  }


  // ========================================
  // NEW: Remove imported memberships
  // during rollback
  // ========================================

  function removeImportedWordMemberships(
    wordIds: string[]
  ): boolean {

    if (wordIds.length === 0) {
      return true
    }

    const currentData = dataRef.current

    const importedIdSet = new Set(wordIds)

    const remainingMemberships =
      currentData.memberships.filter(
        membership =>
          !importedIdSet.has(
            membership.wordId
          )
      )

    // Avoid unnecessary storage writes.

    if (
      remainingMemberships.length ===
      currentData.memberships.length
    ) {
      return true
    }

    return commitData({
      ...currentData,

      memberships: remainingMemberships
    })
  }

  // Replace custom memberships for multiple existing words in one write.
  function updateCustomMemberships(updates: CustomMembershipUpdate[]): boolean {
    if (initialState.error) return false

    try {
      const current = dataRef.current
      const next = applyCustomMembershipBatch(current, updates)
      return next === current || commitData(next)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Invalid batch membership update.')
      return false
    }
  }

  function getCurrentFolderSnapshot() {
    const current = dataRef.current
    return {
      nodes: buildFolderNodes(current.folders),
      memberships: current.memberships
    }
  }

  function removeOrphanedMemberships(
    validWordIds: string[]
  ): boolean {
    const currentData = dataRef.current
    const validIds = new Set(validWordIds)

    const remainingMemberships =
      currentData.memberships.filter(
        membership => validIds.has(membership.wordId)
      )

    if (
      remainingMemberships.length ===
      currentData.memberships.length
    ) {
      return true
    }

    return commitData({
      ...currentData,
      memberships: remainingMemberships
    })
  }


  // ========================================
  // Retrieve a word's custom folder IDs
  // ========================================

  function getCustomWordFolderIds(
    wordId: string
  ): string[] {

    return dataRef.current.memberships

      .filter(
        membership =>
          membership.wordId === wordId
      )

      .map(
        membership =>
          membership.folderId
      )
  }


  // ========================================
  // Expose folder management interface
  // ========================================

  return {

    // Folder data

    folders: data.folders,

    nodes,

    memberships: data.memberships,

    error,


    // ========================================
    // Folder management
    // ========================================

    createFolder,

    renameFolder,

    moveFolder,
    moveFolders,

    deleteFolder,
    deleteFolders,


    // ========================================
    // Individual membership management
    // ========================================

    assignWordToFolder,

    removeWordFromFolder,

    toggleMembership,

    setWordFolders,

    removeWordMemberships,


    // ========================================
    // Bulk membership management
    // ========================================

    assignImportedWords,

    removeImportedWordMemberships,

    removeOrphanedMemberships,
    updateCustomMemberships,
    getCurrentFolderSnapshot,


    // ========================================
    // Custom membership retrieval
    // ========================================

    getCustomWordFolderIds,

    // Legacy compatibility.

    getWordFolderIds:
      getCustomWordFolderIds,


    // ========================================
    // Folder hierarchy traversal
    // ========================================

    getChildFolders: (
      parentId: string
    ) =>

      getChildFolders(
        nodes,
        parentId
      ),

    getDescendantIds: (
      folderId: string
    ) =>

      getDescendantIds(
        nodes,
        folderId
      ),

    getAncestorIds: (
      folderId: string
    ) =>

      getAncestorIds(
        nodes,
        folderId
      ),

    getFolderPath: (
      folderId: string
    ) =>

      getFolderPath(
        nodes,
        folderId
      ),

    canMoveFolder: (
      folderId: string,
      newParentId: string
    ) =>

      canMoveFolder(
        nodes,
        folderId,
        newParentId
      ),


    // ========================================
    // Unified vocabulary retrieval
    // ========================================

    getAllWordFolderIds: (
      word: VocabularyWord
    ) =>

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


    // ========================================
    // Folder checkbox selection
    // ========================================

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