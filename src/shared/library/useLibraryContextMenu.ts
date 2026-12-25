import { useRef, useState } from 'react'
import type { LibraryRowSelection } from './useRowSelection'

interface LibraryMenu {
  x: number
  y: number
  ids: string[]
  entryId: string
}

export function useLibraryContextMenu(selection: LibraryRowSelection) {
  const [menu, setMenu] = useState<LibraryMenu | null>(null)
  const origin = useRef<HTMLTableRowElement | null>(null)

  function close(restoreFocus: boolean) {
    setMenu(null)
    if (restoreFocus && origin.current?.isConnected) origin.current.focus({ preventScroll: true })
    origin.current = null
  }

  function open(row: HTMLTableRowElement, id: string, x: number, y: number) {
    const ids = selection.isSelected(id) ? [...selection.selectedIds] : [id]
    if (!selection.isSelected(id)) selection.selectRow(id)
    origin.current = row
    setMenu({ x, y, ids, entryId: id })
  }

  return { menu, open, close }
}
