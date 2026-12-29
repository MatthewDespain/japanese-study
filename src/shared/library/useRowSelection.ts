import { useState } from 'react'
import { addSweptRows, emptyRowSelection, getValidSelection, selectAllVisibleRows, selectLibraryRow } from './rowSelection'

export function useRowSelection({ allIds, visibleIds }: {
  allIds: readonly string[]
  visibleIds: readonly string[]
}) {
  const [state, setState] = useState(emptyRowSelection)
  const valid = new Set(allIds)
  const selectedIds = getValidSelection(state.ids, valid)
  const visibleSelectedCount = visibleIds.filter(id => selectedIds.has(id)).length

  function selectRow(id: string, additive = false, range = false) {
    setState(previous => selectLibraryRow(previous, valid, visibleIds, id, additive, range))
  }

  function clearSelection() {
    setState(emptyRowSelection())
  }

  function selectAllVisible() {
    setState(previous => selectAllVisibleRows(previous, valid, visibleIds))
  }

  return {
    selectedIds,
    selectedCount: selectedIds.size,
    hiddenSelectedCount: selectedIds.size - visibleSelectedCount,
    isSelected: (id: string) => selectedIds.has(id),
    selectRow,
    sweepRows: (from:string,to:string)=>setState(previous=>addSweptRows(previous,valid,visibleIds,from,to)),
    clearSelection,
    selectAllVisible
  }
}

export type LibraryRowSelection = ReturnType<typeof useRowSelection>
