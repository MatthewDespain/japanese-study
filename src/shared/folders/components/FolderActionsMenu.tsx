import { layoutPixels } from '../../settings/appearance/appearanceRuntime'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { FolderPlus, Pencil, Trash2 } from 'lucide-react'
import type { KeyboardEvent } from 'react'

interface Props {
  x: number
  y: number
  anchor: HTMLButtonElement
  count: number
  custom: boolean
  onCreate: () => void
  onRename: () => void
  onDelete: () => void
  onClose: (restoreFocus: boolean) => void
}

export default function FolderActionsMenu(props: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const { onClose: close, anchor } = props
  const anchorPosition = useRef<{ left: number; top: number } | null>(null)
  useLayoutEffect(() => {
    const menu = ref.current
    if (!menu) return
    anchorPosition.current = anchor.getBoundingClientRect()
    const rect = menu.getBoundingClientRect()
    menu.style.left = `${layoutPixels(Math.max(8, Math.min(props.x, window.innerWidth - rect.width - 8)))}px`
    menu.style.top = `${layoutPixels(Math.max(8, Math.min(props.y, window.innerHeight - rect.height - 8)))}px`
    menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
  }, [props.x, props.y, anchor])
  useEffect(() => {
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) close(false)
    }
    function scroll(event: Event) {
      if (event.target instanceof Node && ref.current?.contains(event.target)) return
      // A newly focused portal may cause an unrelated scroll event. Only
      // dismiss when the actual source folder moved or disappeared.
      const previous = anchorPosition.current
      const current = anchor.getBoundingClientRect()
      if (!anchor.isConnected || (previous && (Math.abs(current.left - previous.left) > 1 || Math.abs(current.top - previous.top) > 1))) close(false)
    }
    function resize() { close(true) }
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', resize)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', resize)
    }
  }, [close, anchor])
  function act(action: () => void) { close(true); action() }
  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    event.stopPropagation()
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault(); close(true); return
    }
    if (event.key === 'Delete' && props.custom && !event.repeat) {
      event.preventDefault(); act(props.onDelete); return
    }
    if (event.key === 'Insert' && props.count === 1 && !event.repeat) {
      event.preventDefault(); act(props.onCreate); return
    }
    if (event.key === 'F2' && props.custom && props.count === 1) {
      event.preventDefault(); act(props.onRename); return
    }
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
    const index = buttons.findIndex(button => button === document.activeElement)
    const next = event.key === 'ArrowDown' ? (index + 1) % buttons.length
      : event.key === 'ArrowUp' ? (index <= 0 ? buttons.length - 1 : index - 1)
      : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : -1
    if (next >= 0) { event.preventDefault(); buttons[next]?.focus() }
  }
  const items = [
    { label: 'New subfolder', Icon: FolderPlus, disabled: props.count > 1, action: props.onCreate, shortcut: 'Insert' },
    { label: 'Rename', Icon: Pencil, disabled: !props.custom || props.count !== 1, action: props.onRename, shortcut: 'F2' },
    { label: 'Delete', Icon: Trash2, disabled: !props.custom, action: props.onDelete, shortcut: 'Del', danger: true }
  ]
  return createPortal(
    <div ref={ref} className="context-menu" role="menu" aria-label="Folder actions"
      style={{ left: props.x, top: props.y }} onKeyDown={keyDown} onContextMenu={event => { event.preventDefault(); event.stopPropagation() }}>
      <div className="context-menu-heading" role="presentation">{props.count} selected folder(s)</div>
      {items.map(({ label, Icon, disabled, action, shortcut, danger }) => (
        <button key={label} type="button" role="menuitem" tabIndex={-1} disabled={disabled}
          className={danger ? 'context-menu-danger context-menu-divider' : undefined} onClick={() => act(action)}>
          <Icon size={15} aria-hidden="true" /><span>{label}</span>{shortcut && <small>{shortcut}</small>}
        </button>
      ))}
    </div>, document.body
  )
}
