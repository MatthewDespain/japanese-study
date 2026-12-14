import type { FolderNode } from './types'
import { canMoveFolder } from './tree'
import { normalizeFolderName } from './movement'

export const FOLDER_DRAG_TYPE = 'application/x-japanese-study-folder'

export interface FolderEntryDrop {
  mimeType: string
  active: boolean
  targetId: string | null
  getDropEffect: (node: FolderNode) => 'move' | 'copy' | null
  onTargetChange: (id: string | null) => void
  onDrop: (id: string) => void
}

export function folderDropStatus(nodes: FolderNode[], sourceId: string, targetId: string): 'move' | 'unchanged' | 'invalid' {
  if (!canMoveFolder(nodes, sourceId, targetId)) return 'invalid'
  const source = nodes.find(node => node.id === sourceId)
  if (!source) return 'invalid'
  if (source.parentId === targetId) return 'unchanged'
  if (nodes.some(node => node.id !== sourceId && node.parentId === targetId && normalizeFolderName(node.name) === normalizeFolderName(source.name))) return 'invalid'
  return 'move'
}
