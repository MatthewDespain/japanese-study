import { useMemo, useState, useSyncExternalStore } from 'react'
import type { FolderNode } from './types'
import { getFolderSelectionState } from './tree'
import { createFolderSelectionStore, selectedFolderIds } from './folderSelectionStore'
import type { FolderSelectionStore } from './folderSelectionStore'

/** A local store by default; study pages explicitly share their view store. */
export function useFolderSelection(nodes: FolderNode[], sharedStore?: FolderSelectionStore) {
  const [localStore] = useState(createFolderSelectionStore)
  const store = sharedStore ?? localStore
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
  const selectedIds = useMemo(() => selectedFolderIds(nodes, state), [nodes, state])
  const currentFolderId = state.navigatedFolder && nodes.some(node => node.id === state.navigatedFolder) ? state.navigatedFolder : null
  return {
    selectedIds,
    currentFolderId,
    getSelectionState: (id: string) => getFolderSelectionState(nodes, id, selectedIds),
    toggleFolder: (id: string) => store.toggle(nodes, id),
    selectOnlyFolder: (id: string) => store.selectOnly(nodes, id),
    addFolderSelection: (id: string) => store.add(nodes, id),
    selectAll: store.selectAll,
    clearSelection: store.clear,
    isAllSelected: selectedIds.length === nodes.length
  }
}
