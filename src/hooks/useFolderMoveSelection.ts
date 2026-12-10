import { useState } from 'react'
import type { FolderNode } from '../types/folder'

export function useFolderMoveSelection(nodes: FolderNode[]) {
  const [ids, setIds] = useState<string[]>([])
  const valid = new Set(nodes.filter(node => node.type === 'custom').map(node => node.id))
  const selectedIds = ids.filter(id => valid.has(id))
  function select(id: string, additive: boolean) {
    if (!valid.has(id)) {
      if (!additive) setIds([])
      return
    }
    setIds(previous => {
      if (!additive) return [id]
      const current = previous.filter(value => valid.has(value))
      return current.includes(id) ? current.filter(value => value !== id) : [...current, id]
    })
  }
  return { selectedIds, select, clear: () => setIds([]) }
}
