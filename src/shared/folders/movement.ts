import type { FolderData, FolderNode } from './types'
import { buildFolderNodes, getAncestorIds, canMoveFolder } from './tree'

export function normalizeFolderName(name: string): string {
  return name.normalize('NFKC').trim().toLowerCase()
}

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
  const rootSet = new Set(roots)
  const names = new Set(nodes.filter(node => node.parentId === targetId && !rootSet.has(node.id)).map(node => normalizeFolderName(node.name)))
  for (const id of roots) {
    const name = normalizeFolderName(byId.get(id)!.name)
    if (names.has(name)) throw new Error('A folder with this name already exists in the destination.')
    names.add(name)
  }
  return roots.filter(id => byId.get(id)!.parentId !== targetId)
}

export function applyBulkFolderMove<Membership extends { folderId: string }>(
  data: FolderData<Membership>,
  ids: readonly string[],
  targetId: string,
  now: number,
  nodes = buildFolderNodes(data.folders)
): FolderData<Membership> {
  const changes = new Set(planBulkFolderMove(nodes, ids, targetId))
  if (!changes.size) return data
  return { ...data, folders: data.folders.map(folder => changes.has(folder.id) ? { ...folder, parentId: targetId, updatedAt: now } : folder) }
}
