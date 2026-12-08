
import { useState } from 'react'

import {
  USF_FOLDER_ID,
  CUSTOM_CONTENT_FOLDER_ID
} from '../types/folder'

const STORAGE_KEY =
  'japanese-study-folder-expansion-v2'

const LEGACY_STORAGE_KEY =
  'japanese-study-folder-expansion-v1'


// ========================================
// Default expansion
// ========================================

function defaultExpansion(): string[] {

  return [
    USF_FOLDER_ID,
    CUSTOM_CONTENT_FOLDER_ID
  ]
}


// ========================================
// Load saved expansion
// ========================================

function loadExpansion(): string[] {

  try {

    const stored =
      localStorage.getItem(STORAGE_KEY)

    if (stored !== null) {

      const parsed: unknown =
        JSON.parse(stored)

      if (!Array.isArray(parsed)) {
        return defaultExpansion()
      }

      return parsed.filter(
        (id): id is string =>
          typeof id === 'string' &&
          id !== 'main'
      )
    }


    // Migrate previous expansion state.

    const legacy = localStorage.getItem(
      LEGACY_STORAGE_KEY
    )

    if (legacy !== null) {

      const parsed: unknown =
        JSON.parse(legacy)

      if (Array.isArray(parsed)) {

        const previousIds = parsed.filter(
          (id): id is string =>
            typeof id === 'string' &&
            id !== 'main'
        )

        return [
          ...new Set([
            ...defaultExpansion(),
            ...previousIds
          ])
        ]
      }
    }

    return defaultExpansion()

  } catch {
    return defaultExpansion()
  }
}


// ========================================
// Folder expansion hook
// ========================================

export function useFolderExpansion() {

  const [expandedIds, setExpandedIds] =
    useState<string[]>(loadExpansion)


  function updateExpansion(
    ids: string[]
  ) {

    const uniqueIds = [...new Set(ids)]

    setExpandedIds(uniqueIds)

    try {

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(uniqueIds)
      )

    } catch {
      // Expansion remains functional
      // during the current session.
    }
  }


  function isExpanded(
    folderId: string
  ): boolean {

    return expandedIds.includes(folderId)
  }


  function toggleExpanded(
    folderId: string
  ) {

    const updated =
      expandedIds.includes(folderId)
        ? expandedIds.filter(
            id => id !== folderId
          )
        : [...expandedIds, folderId]

    updateExpansion(updated)
  }


  function expandFolder(
    folderId: string
  ) {

    updateExpansion([
      ...expandedIds,
      folderId
    ])
  }


  function expandAll(
    folderIds: string[]
  ) {

    updateExpansion(folderIds)
  }


  function collapseAll() {

    updateExpansion([])
  }


  return {

    expandedIds,
    isExpanded,
    toggleExpanded,
    expandFolder,
    expandAll,
    collapseAll

  }
}
