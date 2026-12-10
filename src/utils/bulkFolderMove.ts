import type { FolderData, FolderNode } from '../types/folder'
import { buildFolderNodes, getAncestorIds, canMoveFolder } from './folderUtils'

export function planBulkFolderMove(nodes: FolderNode[], selectedIds: readonly string[], targetId: string): string[] {
  const ids = [...new Set(selectedIds)]
  const selected = new Set(ids)
  const byId = new Map(nodes.map(node => [node.id, node]))
  if (!ids.length || !byId.has(targetId) || ids.some(id => byId.get(id)?.type !== 'custom')) {
    throw new Error('Invalid folder selection or destination.')
  }
  const roots = ids.filter(id => !getAncestorIds(nodes, id).some(ancestor => selected.has(ancestor)))
  if (!roots.length || roots.some(id => !canMoveFolder(nodes, id, targetId))) {
    throw new Error('Cannot move a folder into itself or its descendants.')
  }
  const normalize = (name: string) => name.normalize('NFKC').trim().toLowerCase()
  const rootSet = new Set(roots)
  const names = new Set(nodes.filter(node => node.parentId === targetId && !rootSet.has(node.id)).map(node => normalize(node.name)))
  for (const id of roots) {
    const name = normalize(byId.get(id)!.name)
    if (names.has(name)) throw new Error('A folder with this name already exists in the destination.')
    names.add(name)
  }
  return roots.filter(id => byId.get(id)!.parentId !== targetId)
}

export function applyBulkFolderMove(data: FolderData, ids: readonly string[], targetId: string, now: number): FolderData {
  const changes = new Set(planBulkFolderMove(buildFolderNodes(data.folders), ids, targetId))
  if (!changes.size) return data
  return { ...data, folders: data.folders.map(folder => changes.has(folder.id) ? { ...folder, parentId: targetId, updatedAt: now } : folder) }
}
