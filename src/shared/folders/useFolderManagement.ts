import { useMemo, useRef, useState } from 'react'
import { CUSTOM_CONTENT_FOLDER_ID } from './types'
import type { CustomFolder, FolderData } from './types'
import type { FolderStorage } from './storage'
import { buildFolderNodes, canMoveFolder, getDescendantIds } from './tree'
import { applyBulkFolderMove, normalizeFolderName } from './movement'

export function useFolderManagement<Membership extends { folderId: string }>(
  storage: FolderStorage<Membership>,
  buildNodes: (folders: CustomFolder[]) => ReturnType<typeof buildFolderNodes> = buildFolderNodes,
  external?: { data: FolderData<Membership>; current: () => FolderData<Membership>; save: (data: FolderData<Membership>) => boolean }
) {
  const [initialState] = useState(() => {
    try {
      return {
        data: external ? external.data : storage.load(),
        error: ''
      }
    } catch (error) {
      return {
        data: storage.createEmpty(),
        error:
          error instanceof Error
            ? error.message
            : 'Unable to load folder data.'
      }
    }
  })

  const [localData, setData] =
    useState<FolderData<Membership>>(initialState.data)

  const [error, setError] =
    useState(initialState.error)

  const data = external?.data ?? localData
  const dataRef = useRef(data)
  const getCurrentData = () => external ? external.current() : dataRef.current

  const nodes = useMemo(() => buildNodes(data.folders), [buildNodes, data.folders])


  // ========================================
  // Save folder data
  // ========================================

  function commitData(
    nextData: FolderData<Membership>
  ): boolean {

    if (initialState.error) {
      setError(
        'Folder changes cannot be saved because ' +
        'the original folder data failed to load.'
      )

      return false
    }

    try {

      if (external) {
        if (!external.save(nextData)) return false
        setError('')
        return true
      }
      storage.save(nextData)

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
  // Check for duplicate sibling names
  // ========================================

  function hasDuplicateFolderName(
    name: string,
    parentId: string | null,
    excludedId?: string
  ): boolean {

    const currentNodes = buildNodes(
      getCurrentData().folders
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

    const currentData = getCurrentData()

    const currentNodes = buildNodes(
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

    const folder: CustomFolder = {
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

    const currentData = getCurrentData()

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
      const current = getCurrentData()
      const next = applyBulkFolderMove(current, ids, targetId, Date.now(), buildNodes(current.folders))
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

    const currentData = getCurrentData()

    const currentNodes = buildNodes(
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
    const currentData = getCurrentData()
    const currentNodes = buildNodes(currentData.folders)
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



  return {
    data, nodes, error, setError, getCurrentData, commitData, loadFailed: Boolean(initialState.error),
    createFolder, renameFolder, moveFolder, moveFolders, deleteFolder, deleteFolders
  }
}
