import { useVocabularyRepository } from '../../storage/live/useVocabularyRepository'
import { useFolderManagement } from '../../../../shared/folders/useFolderManagement'
import {
  getChildFolders, getDescendantIds, getAncestorIds, getFolderPath, canMoveFolder,
  getFolderSelectionState, toggleFolderSelection
} from '../../../../shared/folders/tree'
import type { CustomMembershipUpdate } from '../types/bulkFolderAssignment'
import { applyCustomMembershipBatch } from '../storage/bulkAssignmentStorage'
import type { VocabularyWord } from '../../types/vocab'
import { vocabularyFolderStorage } from '../storage/folderStorage'
import {
  buildVocabularyFolderNodes, getWordFolderIds, getDirectFolderWords, getFolderWords, getSelectedFolderWords
} from '../utils/vocabularyFolderMembership'

export function useFolders() {
  const { session, snapshot } = useVocabularyRepository()
  const {
    data, nodes, error, setError, getCurrentData, commitData, loadFailed,
    createFolder, renameFolder, moveFolder, moveFolders, deleteFolder, deleteFolders
  } = useFolderManagement(vocabularyFolderStorage, buildVocabularyFolderNodes, { data: snapshot.folders, current: () => session.current().folders, save: session.setFolders })

  // ========================================
  // Assign a word to a custom folder
  // ========================================

  function assignWordToFolder(
    wordId: string,
    folderId: string
  ): boolean {

    const currentData = getCurrentData()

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

    const currentData = getCurrentData()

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

    const currentData = getCurrentData()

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

    const currentData = getCurrentData()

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

    const currentData = getCurrentData()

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

    const currentData = getCurrentData()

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
    if (loadFailed) return false

    try {
      const current = getCurrentData()
      const next = applyCustomMembershipBatch(current, updates)
      return next === current || commitData(next)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Invalid batch membership update.')
      return false
    }
  }

  function getCurrentFolderSnapshot() {
    const current = getCurrentData()
    return {
      nodes: buildVocabularyFolderNodes(current.folders),
      memberships: current.memberships
    }
  }

  function removeOrphanedMemberships(
    validWordIds: string[]
  ): boolean {
    const currentData = getCurrentData()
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

    return getCurrentData().memberships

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
