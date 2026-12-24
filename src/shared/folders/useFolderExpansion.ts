import { useState } from 'react'

export interface FolderExpansionStorage {
  load(): string[]
  save(ids: string[]): void
}

type FolderExpansionOptions = {
  key: string
  defaultIds: readonly string[]
  legacyKey?: string
  ignoredIds?: readonly string[]
  storage?: Pick<Storage, 'getItem' | 'setItem'>
}

export function createFolderExpansionStorage({
  key, defaultIds, legacyKey, ignoredIds = [], storage
}: FolderExpansionOptions): FolderExpansionStorage {
  const getIds = (value: unknown): string[] | null => Array.isArray(value)
    ? value.filter((id): id is string => typeof id === 'string' && !ignoredIds.includes(id))
    : null

  return {
    load() {
      try {
        const backend = storage ?? localStorage
        const saved = backend.getItem(key)
        if (saved !== null) return getIds(JSON.parse(saved)) ?? [...defaultIds]

        const previous = legacyKey === undefined ? null : backend.getItem(legacyKey)
        const legacyIds = previous === null ? null : getIds(JSON.parse(previous))
        return legacyIds ? [...new Set([...defaultIds, ...legacyIds])] : [...defaultIds]
      } catch {
        return [...defaultIds]
      }
    },
    save(ids) {
      (storage ?? localStorage).setItem(key, JSON.stringify(ids))
    }
  }
}

/** Keep one expansion preference alive across mutually exclusive panels.
 * A failed persistent save still preserves the latest in-memory state. */
export function createSessionFolderExpansionStorage(storage: FolderExpansionStorage): FolderExpansionStorage {
  let current: string[] | undefined
  return {
    load() {
      if (current === undefined) current = [...storage.load()]
      return [...current]
    },
    save(ids) {
      current = [...ids]
      storage.save([...current])
    }
  }
}

export function useFolderExpansion(storage: FolderExpansionStorage) {

  const [expandedIds, setExpandedIds] =
    useState<string[]>(storage.load)


  function updateExpansion(
    ids: string[]
  ) {

    const uniqueIds = [...new Set(ids)]

    setExpandedIds(uniqueIds)

    try {

      storage.save(uniqueIds)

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
