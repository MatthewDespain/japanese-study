import type { FolderNode } from './types'

/** Count unique items in each folder and its descendants, independently of selection. */
export function countFolderItems<Item>(nodes: readonly FolderNode[], items: readonly Item[], itemId: (item: Item) => string, folderIds: (item: Item) => readonly string[]): Map<string, number> {
  const parents = new Map(nodes.map(node => [node.id, node.parentId]))
  const sets = new Map(nodes.map(node => [node.id, new Set<string>()]))
  for (const item of items) {
    const visited = new Set<string>()
    for (const folderId of folderIds(item)) {
      let id: string | null | undefined = folderId
      while (id != null && parents.has(id) && !visited.has(id)) {
        visited.add(id)
        sets.get(id)?.add(itemId(item))
        id = parents.get(id)
      }
    }
  }
  return new Map([...sets].map(([id, set]) => [id, set.size]))
}
