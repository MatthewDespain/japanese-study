import { interfaceScale } from '../settings/appearance/appearanceRuntime'
import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import { clippedDragEdgeSpeed, FOLDER_HOVER_DELAY_MS, retainHoverBranches } from './folderDragAssist'
import { FOLDER_DRAG_TYPE } from './folderDrop'

// Use the existing scrollable layout rather than introducing an overflow container
// that would clip folder context menus or change the explorer's dimensions.
function scrollContainers(tree: HTMLElement): HTMLElement[] {
  const result: HTMLElement[] = []
  const page = document.scrollingElement
  for (let element: HTMLElement | null = tree; element && element !== page; element = element.parentElement) {
    if (/(auto|scroll|overlay)/.test(getComputedStyle(element).overflowY)) result.push(element)
  }
  if (page instanceof HTMLElement) result.push(page)
  return result
}

export function useFolderDragAssist(treeRef: RefObject<HTMLDivElement | null>, active: boolean, entryDragType?: string): readonly string[] {
  const [temporaryIds, setTemporaryIds] = useState<string[]>([])

  useEffect(() => {
    const tree = treeRef.current
    if (!active || !tree) return
    let pointer: { x: number; y: number } | null = null
    let frame = 0
    let lastFrame = 0
    let hoveredId: string | null = null
    let hoveredSince = 0
    let opened: string[] = []
    let remainder = 0
    let lastScroller: HTMLElement | null = null
    let finishTimer: number | undefined

    function stopTracking() {
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      pointer = null
      lastFrame = 0
      hoveredId = null
      remainder = 0
      lastScroller = null
    }

    function stop() {
      if (finishTimer !== undefined) window.clearTimeout(finishTimer)
      finishTimer = undefined
      stopTracking()
      if (opened.length) {
        opened = []
        setTemporaryIds([])
      }
    }

    function onDrop() {
      // This capture listener runs before React's destination handler.
      // Pause scrolling immediately, but keep hover-opened descendants
      // mounted until the native drop has reached the destination row.
      stopTracking()
      if (finishTimer !== undefined) window.clearTimeout(finishTimer)
      finishTimer = window.setTimeout(stop, 0)
    }

    function tick(now: number) {
      frame = 0
      if (!pointer || !tree) return
      const { x, y } = pointer
      const hit = document.elementFromPoint(x, y)
      if (!hit || !tree.contains(hit)) { stop(); return }
      // Keep an automatically opened branch while hovering its row or any descendant.
      const branchIds: string[] = []
      for (let element: Element | null = hit; element && element !== tree; element = element.parentElement) {
        if (element instanceof HTMLElement && element.dataset.folderBranchId) branchIds.push(element.dataset.folderBranchId)
      }
      const retained = retainHoverBranches(opened, branchIds)
      if (retained.length !== opened.length) {
        opened = retained
        setTemporaryIds(opened)
        // Recompute the hit after collapsing a branch, which can shift other rows.
        hoveredId = null
        hoveredSince = now
        frame = requestAnimationFrame(tick)
        return
      }
      const row = hit.closest<HTMLElement>('[data-folder-hover-expand]')
      const id = row?.dataset.folderHoverExpand ?? null
      if (id !== hoveredId) {
        hoveredId = id
        hoveredSince = now
      }
      if (id && !opened.includes(id) && now - hoveredSince >= FOLDER_HOVER_DELAY_MS) {
        opened = [...opened, id]
        setTemporaryIds(opened)
      }

      const dt = lastFrame ? Math.min(now - lastFrame, 50) / 1000 : 0
      lastFrame = now
      const containers = scrollContainers(tree)
      const treeRect = tree.getBoundingClientRect()
      let top = Math.max(0, treeRect.top)
      let bottom = Math.min(window.innerHeight, treeRect.bottom)
      for (const container of containers) {
        if (container === document.scrollingElement) continue
        const rect = container.getBoundingClientRect()
        top = Math.max(top, rect.top + container.clientTop*interfaceScale())
        bottom = Math.min(bottom, rect.top + (container.clientTop + container.clientHeight)*interfaceScale())
      }
      const speed = clippedDragEdgeSpeed(y, top, bottom, treeRect.top, treeRect.bottom)
      const scroller = speed === 0 ? null : containers.find(element => speed < 0
        ? element.scrollTop > 0
        : element.scrollTop < element.scrollHeight - element.clientHeight - 1) ?? null
      if (scroller !== lastScroller || speed * remainder < 0) remainder = 0
      lastScroller = scroller
      if (scroller) {
        remainder += speed * dt
        const pixels = Math.trunc(remainder)
        remainder -= pixels
        if (pixels) scroller.scrollTop += pixels
      } else remainder = 0
      frame = requestAnimationFrame(tick)
    }

    function onDragOver(event: DragEvent) {
      const types = event.dataTransfer?.types
      if (!types?.includes(FOLDER_DRAG_TYPE) && !(entryDragType && types?.includes(entryDragType))) return
      if (!(event.target instanceof Node) || !tree?.contains(event.target)) { stop(); return }
      pointer = { x: event.clientX, y: event.clientY }
      if (!frame) frame = requestAnimationFrame(tick)
    }

    function onDragLeave(event: DragEvent) {
      // Moving between descendants is not leaving the explorer.
      if (event.relatedTarget instanceof Node && tree?.contains(event.relatedTarget)) return
      // Some browsers report an empty coordinate on the final dragleave,
      // immediately before drop. Wait for a real outside dragover or dragend.
      if (event.clientX === 0 && event.clientY === 0) return
      if (event.target instanceof Node && tree?.contains(event.target)) {
        const hit = document.elementFromPoint(event.clientX, event.clientY)
        if (!hit || !tree.contains(hit)) stop()
      }
      if (event.clientX <= 0 || event.clientY <= 0 || event.clientX >= window.innerWidth || event.clientY >= window.innerHeight) stop()
    }

    document.addEventListener('dragover', onDragOver, true)
    document.addEventListener('dragleave', onDragLeave, true)
    document.addEventListener('drop', onDrop, true)
    document.addEventListener('dragend', stop, true)
    return () => {
      stop()
      document.removeEventListener('dragover', onDragOver, true)
      document.removeEventListener('dragleave', onDragLeave, true)
      document.removeEventListener('drop', onDrop, true)
      document.removeEventListener('dragend', stop, true)
    }
  }, [treeRef, active, entryDragType])
  return active ? temporaryIds : []
}
