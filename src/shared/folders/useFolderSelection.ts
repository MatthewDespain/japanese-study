import { useMemo, useState } from 'react'

import type {
  FolderNode
} from './types'

import {
  getDescendantIds,
  getFolderSelectionState,
  toggleFolderSelection
} from './tree'


export function useFolderSelection(
  nodes: FolderNode[]
) {

  const [selection, setSelection] =
    useState<string[] | null>(null)

  const [navigatedFolder, setNavigatedFolder] =
    useState<string | null>(null)

  const validIds = useMemo(() => new Set(nodes.map(node => node.id)), [nodes])
  const selectedIds = useMemo(() => selection === null
    ? nodes.map(node => node.id)
    : selection.filter(id => validIds.has(id)), [nodes, selection, validIds])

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


  // Add a search result and its descendants without replacing the filter.
  function addFolderSelection(folderId: string) {
    if (!validIds.has(folderId)) return

    // A multi-folder filter is not direct navigation to a single folder.
    setNavigatedFolder(null)
    setSelection(previous => {
      if (previous === null) return null
      const updated = new Set(previous.filter(id => validIds.has(id)))
      for (const id of getDescendantIds(nodes, folderId)) updated.add(id)
      return updated.size === nodes.length ? null : [...updated]
    })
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

    addFolderSelection,

    selectAll,

    clearSelection,

    isAllSelected:
      selectedIds.length === nodes.length

  }
}
