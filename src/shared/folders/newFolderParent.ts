import { CUSTOM_CONTENT_FOLDER_ID } from './types'
import type { FolderNode, FolderSelectionState } from './types'

/** Prefer a single highlighted custom folder; otherwise use an unambiguous
 * checked custom subtree. Multiple destinations and academic selections use root. */
export function getNewFolderParent(nodes: readonly FolderNode[], highlighted: readonly string[], getState: (id: string) => FolderSelectionState): string {
  if (highlighted.length === 1 && nodes.some(node => node.id === highlighted[0] && node.type === 'custom')) return highlighted[0]
  if (highlighted.length > 1) return CUSTOM_CONTENT_FOLDER_ID
  const checked = nodes.filter(node => getState(node.id) === 'checked')
  if (!checked.length || checked.some(node => node.type !== 'custom')) return CUSTOM_CONTENT_FOLDER_ID
  const ids = new Set(checked.map(node => node.id))
  const roots = checked.filter(node => !node.parentId || !ids.has(node.parentId))
  return roots.length === 1 ? roots[0].id : CUSTOM_CONTENT_FOLDER_ID
}
