import { useState } from 'react'

import type {
  FolderData,
  VocabularyFolder
} from '../types/folder'

const STORAGE_KEY = 'japanese-study-folders-v1'

function createEmptyData(): FolderData {
  return {
    version: 1,
    folders: [],
    memberships: []
  }
}

function loadFolders(): FolderData {
  const stored = localStorage.getItem(STORAGE_KEY)

  if (!stored) {
    return createEmptyData()
  }

  const data = JSON.parse(stored) as FolderData

  if (
    data.version !== 1 ||
    !Array.isArray(data.folders) ||
    !Array.isArray(data.memberships)
  ) {
    throw new Error('Invalid folder data.')
  }

  return data
}

export function useFolders() {
  const [initial] = useState(() => {
    try {
      return {
        data: loadFolders(),
        error: ''
      }
    } catch {
      return {
        data: createEmptyData(),
        error: 'Unable to load saved folders.'
      }
    }
  })

  const [data, setData] =
    useState<FolderData>(initial.data)

  const [error, setError] =
    useState(initial.error)

  // Save changes to browser storage.
  function commitData(next: FolderData): boolean {
    if (initial.error) {
      return false
    }

    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(next)
      )

      setData(next)
      setError('')

      return true
    } catch {
      setError('Unable to save folder changes.')
      return false
    }
  }

  // Check for duplicate folder names
  // within the same parent folder.
  function isDuplicateName(
    name: string,
    parentId: string | null,
    excludedId?: string
  ): boolean {
    return data.folders.some(folder =>
      folder.id !== excludedId &&
      folder.parentId === parentId &&
      folder.name.toLowerCase() ===
        name.toLowerCase()
    )
  }

  // Create a folder or subfolder.
  function createFolder(
    name: string,
    parentId: string | null = null
  ): boolean {
    const cleaned = name.trim()

    if (!cleaned) {
      setError('Enter a folder name.')
      return false
    }

    if (
      parentId !== null &&
      !data.folders.some(folder =>
        folder.id === parentId
      )
    ) {
      setError('The parent folder does not exist.')
      return false
    }

    if (isDuplicateName(cleaned, parentId)) {
      setError(
        'A folder with this name already exists.'
      )
      return false
    }

    const now = Date.now()

    const folder: VocabularyFolder = {
      id: crypto.randomUUID(),
      name: cleaned,
      parentId,
      createdAt: now,
      updatedAt: now
    }

    return commitData({
      ...data,
      folders: [...data.folders, folder]
    })
  }

  // Rename an existing folder.
  function renameFolder(
    folderId: string,
    name: string
  ): boolean {
    const folder = data.folders.find(
      item => item.id === folderId
    )

    if (!folder) {
      return false
    }

    const cleaned = name.trim()

    if (!cleaned) {
      setError('Enter a folder name.')
      return false
    }

    if (
      isDuplicateName(
        cleaned,
        folder.parentId,
        folderId
      )
    ) {
      setError(
        'A folder with this name already exists.'
      )
      return false
    }

    return commitData({
      ...data,
      folders: data.folders.map(item =>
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

  // Retrieve a folder and all its descendants.
  function getDescendantIds(
    folderId: string
  ): string[] {
    const visited = new Set<string>()

    function visit(id: string) {
      if (visited.has(id)) {
        return
      }

      visited.add(id)

      data.folders
        .filter(folder => folder.parentId === id)
        .forEach(folder => visit(folder.id))
    }

    visit(folderId)

    return [...visited]
  }

  // Delete a folder and its descendants.
  // Vocabulary entries are not deleted.
  function deleteFolder(
    folderId: string
  ): boolean {
    const deletedIds = new Set(
      getDescendantIds(folderId)
    )

    return commitData({
      ...data,

      folders: data.folders.filter(folder =>
        !deletedIds.has(folder.id)
      ),

      memberships: data.memberships.filter(
        membership =>
          !deletedIds.has(membership.folderId)
      )
    })
  }

  // Retrieve vocabulary in a folder,
  // including all descendant folders.
  function getFolderWordIds(
    folderId: string
  ): string[] {
    const folderIds = new Set(
      getDescendantIds(folderId)
    )

    return [
      ...new Set(
        data.memberships
          .filter(membership =>
            folderIds.has(membership.folderId)
          )
          .map(membership => membership.wordId)
      )
    ]
  }

  // Retrieve folders containing a specific word.
  function getWordFolderIds(
    wordId: string
  ): string[] {
    return data.memberships
      .filter(item => item.wordId === wordId)
      .map(item => item.folderId)
  }

  // Add or remove a word from a folder.
  function toggleMembership(
    wordId: string,
    folderId: string
  ): boolean {
    if (
      !data.folders.some(folder =>
        folder.id === folderId
      )
    ) {
      setError('The folder does not exist.')
      return false
    }

    const exists = data.memberships.some(
      item =>
        item.wordId === wordId &&
        item.folderId === folderId
    )

    const memberships = exists
      ? data.memberships.filter(
          item =>
            !(
              item.wordId === wordId &&
              item.folderId === folderId
            )
        )
      : [
          ...data.memberships,
          { wordId, folderId }
        ]

    return commitData({
      ...data,
      memberships
    })
  }

  // Remove folder references when a word
  // is permanently deleted.
  function removeWordMemberships(
    wordId: string
  ): boolean {
    return commitData({
      ...data,
      memberships: data.memberships.filter(
        item => item.wordId !== wordId
      )
    })
  }

  return {
    folders: data.folders,
    memberships: data.memberships,
    error,

    createFolder,
    renameFolder,
    deleteFolder,

    getDescendantIds,
    getFolderWordIds,
    getWordFolderIds,

    toggleMembership,
    removeWordMemberships
  }
}