export interface RowSelectionState {
  ids: ReadonlySet<string>
  anchor: string | null
  order: readonly string[]
}

export function emptyRowSelection(): RowSelectionState {
  return { ids: new Set(), anchor: null, order: [] }
}

export function getValidSelection(ids: ReadonlySet<string>, valid: ReadonlySet<string>): Set<string> {
  return new Set([...ids].filter(id => valid.has(id)))
}

export function selectLibraryRow(
  previous: RowSelectionState,
  valid: ReadonlySet<string>,
  visibleIds: readonly string[],
  id: string,
  additive = false,
  range = false
): RowSelectionState {
  const index = visibleIds.indexOf(id)
  if (!valid.has(id) || index < 0) return previous
  const next = additive ? getValidSelection(previous.ids, valid) : new Set<string>()
  const sameOrder = previous.order.length === visibleIds.length &&
    previous.order.every((value, i) => value === visibleIds[i])
  const anchorIndex = previous.anchor !== null && sameOrder ? visibleIds.indexOf(previous.anchor) : -1
  if (range && anchorIndex >= 0) {
    for (const value of visibleIds.slice(Math.min(index, anchorIndex), Math.max(index, anchorIndex) + 1)) {
      next.add(value)
    }
    return { ids: next, anchor: previous.anchor, order: [...visibleIds] }
  }
  if (additive && !range && next.has(id)) next.delete(id)
  else next.add(id)
  return { ids: next, anchor: id, order: [...visibleIds] }
}

export function selectAllVisibleRows(
  previous: RowSelectionState,
  valid: ReadonlySet<string>,
  visibleIds: readonly string[]
): RowSelectionState {
  return {
    ids: new Set([...getValidSelection(previous.ids, valid), ...visibleIds]),
    anchor: visibleIds[0] ?? null,
    order: [...visibleIds]
  }
}

/** A Ctrl-drag adds the swept visible range without toggling entries already
 * selected (including selections from other pages). */
export function addSweptRows(previous:RowSelectionState,valid:ReadonlySet<string>,visibleIds:readonly string[],from:string,to:string):RowSelectionState {
  const a=visibleIds.indexOf(from),b=visibleIds.indexOf(to)
  if(a<0||b<0)return previous
  const ids=getValidSelection(previous.ids,valid)
  for(const id of visibleIds.slice(Math.min(a,b),Math.max(a,b)+1))if(valid.has(id))ids.add(id)
  return {ids,anchor:to,order:[...visibleIds]}
}
