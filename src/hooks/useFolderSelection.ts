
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

  // Null represents the entire library,
  // including both root folders.

  const [selection, setSelection] =
    useState<string[] | null>(null)

  const validIds = new Set(
    nodes.map(node => node.id)
  )

  const selectedIds =
    selection === null
      ? nodes.map(node => node.id)
      : selection.filter(
          id => validIds.has(id)
        )


  // ========================================
  // Retrieve checkbox state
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
  // Toggle a folder branch
  // ========================================

  function toggleFolder(
    folderId: string
  ) {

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

    setSelection(
      getDescendantIds(
        nodes,
        folderId
      )
    )
  }


  // ========================================
  // Select the entire library
  // ========================================

  function selectAll() {
    setSelection(null)
  }


  // ========================================
  // Deselect everything
  // ========================================

  function clearSelection() {
    setSelection([])
  }


  return {

    selectedIds,
    getSelectionState,
    toggleFolder,
    selectOnlyFolder,
    selectAll,
    clearSelection,

    isAllSelected:
      selectedIds.length === nodes.length

  }
}
