import type { FolderNode } from '../types/folder'
import { canMoveFolder } from './folderUtils'

export const FOLDER_DRAG_TYPE = 'application/x-japanese-study-folder'

export function folderDropStatus(nodes: FolderNode[], sourceId: string, targetId: string): 'move' | 'unchanged' | 'invalid' {
  if (!canMoveFolder(nodes, sourceId, targetId)) return 'invalid'
  const source = nodes.find(node => node.id === sourceId)
  if (!source) return 'invalid'
  if (source.parentId === targetId) return 'unchanged'
  const normalize = (name: string) => name.normalize('NFKC').trim().toLowerCase()
  if (nodes.some(node => node.id !== sourceId && node.parentId === targetId && normalize(node.name) === normalize(source.name))) return 'invalid'
  return 'move'
}
