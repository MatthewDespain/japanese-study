import { useState } from 'react'

import type {
  FolderNode
} from '../types/folder'

import {
  getDescendantIds,
  getFolderSelectionState,
  toggleFolderSelection
} from '../utils/folderUtils'


export function useFolderSelection(
  nodes: FolderNode[]
) {

  const [selection, setSelection] =
    useState<string[] | null>(null)

  const [navigatedFolder, setNavigatedFolder] =
    useState<string | null>(null)

  const validIds = new Set(
    nodes.map(node => node.id)
  )

  const selectedIds =
    selection === null

      ? nodes.map(node => node.id)

      : selection.filter(
          id => validIds.has(id)
        )

  const currentFolderId =
    navigatedFolder &&
    validIds.has(navigatedFolder)

      ? navigatedFolder

      : null


  // ========================================
  // Retrieve selection state
  // ========================================

  function getSelectionState(
    folderId: string
  ) {

    return getFolderSelectionState(
      nodes,
      folderId,
      selectedIds
    )
  }


  // ========================================
  // Toggle folder checkbox
  // ========================================

  function toggleFolder(
    folderId: string
  ) {

    // Checkbox selection is independent
    // from direct folder navigation.

    setNavigatedFolder(null)

    setSelection(previous => {

      const current =
        previous === null

          ? nodes.map(node => node.id)

          : previous.filter(
              id => validIds.has(id)
            )

      const updated = toggleFolderSelection(
        nodes,
        folderId,
        current
      )

      return updated.length === nodes.length

        ? null

        : updated
    })
  }


  // ========================================
  // Navigate directly into a folder
  // ========================================

  function selectOnlyFolder(
    folderId: string
  ) {

    if (!validIds.has(folderId)) {
      return
    }

    setNavigatedFolder(folderId)

    setSelection(
      getDescendantIds(
        nodes,
        folderId
      )
    )
  }


  // ========================================
  // Select entire library
  // ========================================

  function selectAll() {

    setNavigatedFolder(null)

    setSelection(null)
  }


  // ========================================
  // Clear selection
  // ========================================

  function clearSelection() {

    setNavigatedFolder(null)

    setSelection([])
  }


  return {

    selectedIds,

    currentFolderId,

    getSelectionState,

    toggleFolder,

    selectOnlyFolder,

    selectAll,

    clearSelection,

    isAllSelected:
      selectedIds.length === nodes.length

  }
}