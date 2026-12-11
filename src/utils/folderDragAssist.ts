export const FOLDER_HOVER_DELAY_MS = 600
export const DRAG_EDGE_SIZE = 48
export const MAX_DRAG_SCROLL_SPEED = 720 // CSS pixels per second

// Scale speed by proximity to an edge. Never scroll outside the visible area.
export function dragEdgeSpeed(y: number, top: number, bottom: number): number {
  if (bottom <= top || y < top || y > bottom) return 0
  const edge = Math.min(DRAG_EDGE_SIZE, (bottom - top) / 2)
  if (y < top + edge) return -MAX_DRAG_SCROLL_SPEED * (1 - (y - top) / edge)
  if (y > bottom - edge) return MAX_DRAG_SCROLL_SPEED * (1 - (bottom - y) / edge)
  return 0
}

export function canHoverExpand(hasChildren: boolean, expanded: boolean, vocabularyActive: boolean, folderActive: boolean, folderValid: boolean): boolean {
  // Academic containers may be invalid vocabulary destinations but must remain navigable.
  return hasChildren && !expanded && (vocabularyActive || (folderActive && folderValid))
}

// The hit branch includes the hovered node and all of its ancestors.
// A temporary expansion is retained only while the pointer remains in that branch.
export function retainHoverBranches(opened: readonly string[], hitBranchIds: readonly string[]): string[] {
  const path = new Set(hitBranchIds)
  return opened.filter(id => path.has(id))
}
