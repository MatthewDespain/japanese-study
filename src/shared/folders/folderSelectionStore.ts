import type { FolderNode } from './types'
import { getDescendantIds, toggleFolderSelection } from './tree'

export interface FolderSelectionSnapshot {
  readonly selection: readonly string[] | null
  readonly navigatedFolder: string | null
}

export function selectedFolderIds(nodes: readonly FolderNode[], snapshot: FolderSelectionSnapshot): string[] {
  if (snapshot.selection === null) return nodes.map(node => node.id)
  const valid = new Set(nodes.map(node => node.id))
  return snapshot.selection.filter(id => valid.has(id))
}

/** UI state only, independent of any module's repository and folder memberships. */
export function createFolderSelectionStore() {
  let snapshot: FolderSelectionSnapshot = { selection: null, navigatedFolder: null }
  const listeners = new Set<() => void>()
  function update(selection: readonly string[] | null, navigatedFolder: string | null = null) {
    snapshot = { selection, navigatedFolder }
    listeners.forEach(listener => listener())
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    toggle(nodes: FolderNode[], id: string) {
      if (!nodes.some(node => node.id === id)) return
      const updated = toggleFolderSelection(nodes, id, selectedFolderIds(nodes, snapshot))
      update(updated.length === nodes.length ? null : updated)
    },
    selectOnly(nodes: FolderNode[], id: string) {
      if (nodes.some(node => node.id === id)) update(getDescendantIds(nodes, id), id)
    },
    add(nodes: FolderNode[], id: string) {
      if (!nodes.some(node => node.id === id) || snapshot.selection === null) return
      const updated = new Set(selectedFolderIds(nodes, snapshot))
      getDescendantIds(nodes, id).forEach(child => updated.add(child))
      update(updated.size === nodes.length ? null : [...updated])
    },
    selectAll() { update(null) },
    clear() { update([]) }
  }
}

export type FolderSelectionStore = ReturnType<typeof createFolderSelectionStore>
