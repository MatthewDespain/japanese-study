import { useState } from 'react'

interface SelectionState {
  ids: Set<string>
  anchor: string | null
  order: readonly string[]
}

export function useVocabularyRowSelection({ allWordIds, visibleWordIds }: {
  allWordIds: readonly string[]
  visibleWordIds: readonly string[]
}) {
  const [state, setState] = useState<SelectionState>(() => ({
    ids: new Set(), anchor: null, order: []
  }))
  const valid = new Set(allWordIds)
  const selectedIds = new Set([...state.ids].filter(id => valid.has(id)))
  const visibleSelectedCount = visibleWordIds.filter(id => selectedIds.has(id)).length

  function selectWord(id: string, additive = false, range = false) {
    if (!valid.has(id) || !visibleWordIds.includes(id)) return
    setState(previous => {
      const ids = new Set([...previous.ids].filter(value => valid.has(value)))
      const index = visibleWordIds.indexOf(id)
      const sameOrder = previous.order.length === visibleWordIds.length &&
        previous.order.every((value, i) => value === visibleWordIds[i])
      const anchorIndex = previous.anchor !== null && sameOrder
        ? visibleWordIds.indexOf(previous.anchor) : -1
      if (range && anchorIndex >= 0) {
        const next = additive ? ids : new Set<string>()
        for (const value of visibleWordIds.slice(Math.min(index, anchorIndex), Math.max(index, anchorIndex) + 1)) {
          next.add(value)
        }
        return { ids: next, anchor: previous.anchor, order: [...visibleWordIds] }
      }
      const next = additive ? ids : new Set<string>()
      if (additive && !range && next.has(id)) next.delete(id)
      else next.add(id)
      return { ids: next, anchor: id, order: [...visibleWordIds] }
    })
  }

  function clearSelection() {
    setState({ ids: new Set(), anchor: null, order: [] })
  }

  function selectAllVisible() {
    setState(previous => ({
      ids: new Set([...previous.ids].filter(id => valid.has(id)).concat(visibleWordIds)),
      anchor: visibleWordIds[0] ?? null,
      order: [...visibleWordIds]
    }))
  }

  function deselectWord(id: string) {
    setState(previous => {
      const ids = new Set([...previous.ids].filter(value => valid.has(value) && value !== id))
      return { ...previous, ids, anchor: previous.anchor === id ? null : previous.anchor }
    })
  }

  return {
    selectedIds,
    selectedCount: selectedIds.size,
    visibleSelectedCount,
    hiddenSelectedCount: selectedIds.size - visibleSelectedCount,
    isSelected: (id: string) => selectedIds.has(id),
    selectWord, clearSelection, selectAllVisible, deselectWord
  }
}
