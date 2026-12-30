import { useRef, useState } from 'react'
import type { DragEvent } from 'react'
import type { FolderEntryDrop } from '../folders/folderDrop'
import type { LibraryRowSelection } from './useRowSelection'

export const ENTRY_DRAG_INTERACTIVE_SELECTOR = 'button,input,a,select,textarea'
export function getLibraryDragIds(selectedIds: ReadonlySet<string>, id: string): string[] {
  return selectedIds.has(id) ? [...selectedIds] : []
}

interface LibraryEntryDragOptions {
  enabled: boolean
  selection: LibraryRowSelection
  mimeType: string
  payload: string
  previewLabel: (count: number) => string
  getDropEffect: FolderEntryDrop['getDropEffect']
  onDrop: (ids: readonly string[], folderId: string) => void
  interactiveSelector?: string
  beforeStart?: () => void
  afterSelection?: () => void
}

/** Common drag gesture only. Domain policies, confirmations and writes belong
 * to the module adapter; the dataTransfer payload is a gesture marker, never
 * an authoritative collection of IDs. */
export function useLibraryEntryDrag({
  enabled, selection, mimeType, payload, previewLabel, getDropEffect, onDrop,
  interactiveSelector = ENTRY_DRAG_INTERACTIVE_SELECTOR, beforeStart, afterSelection
}: LibraryEntryDragOptions) {
  const dragIds = useRef<readonly string[]>([])
  const [count, setCount] = useState(0)
  const [targetId, setTargetId] = useState<string | null>(null)

  function finish() {
    dragIds.current = []
    setCount(0)
    setTargetId(null)
  }

  function start(event: DragEvent<HTMLTableRowElement>, id: string) {
    if (!enabled || !selection.isSelected(id) || (event.target instanceof Element && event.target.closest(interactiveSelector))) {
      event.preventDefault()
      return
    }
    beforeStart?.()
    const ids = getLibraryDragIds(selection.selectedIds, id)
    dragIds.current = ids
    setCount(ids.length)
    setTargetId(null)
    afterSelection?.()
    event.dataTransfer.effectAllowed = 'copyMove'
    event.dataTransfer.setData(mimeType, payload)
    // Native drag preview is captured synchronously by the browser.
    const preview = document.createElement('div')
    preview.className = 'drag-preview'
    preview.textContent = previewLabel(ids.length)
    document.body.append(preview)
    event.dataTransfer.setDragImage(preview, 12, 12)
    window.setTimeout(() => preview.remove(), 0)
  }

  const entryDrop: FolderEntryDrop = {
    active: count > 0 && enabled,
    mimeType,
    targetId,
    getDropEffect,
    onTargetChange: setTargetId,
    onDrop: folderId => {
      const ids = [...dragIds.current]
      finish()
      if (enabled && ids.length) onDrop(ids, folderId)
    }
  }

  return {
    count, entryDrop,
    getRowDragProps: (entry: { id: string }) => ({
      draggable: enabled && selection.isSelected(entry.id),
      onDragStart: (event: DragEvent<HTMLTableRowElement>) => start(event, entry.id),
      onDragEnd: finish
    })
  }
}
