import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { KeyboardEvent } from 'react'
import { Pencil, FolderPlus, FolderMinus, CheckSquare, X, Trash2 } from 'lucide-react'
import '../../styles/vocabularyContextMenu.css'

interface Props {
  x: number
  y: number
  count: number
  canManage: boolean
  onEdit: () => void
  onOrganize: () => void
  onRemove: () => void
  onSelectAll: () => void
  onClear: () => void
  onDelete: () => void
  onClose: (restoreFocus: boolean) => void
}

export default function VocabularyContextMenu(props: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const close = props.onClose
  useLayoutEffect(() => {
    const menu = ref.current
    if (!menu) return
    const rect = menu.getBoundingClientRect()
    menu.style.left = `${Math.max(8, Math.min(props.x, window.innerWidth - rect.width - 8))}px`
    menu.style.top = `${Math.max(8, Math.min(props.y, window.innerHeight - rect.height - 8))}px`
    menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
  }, [props.x, props.y])

  useEffect(() => {
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) close(false)
    }
    function scroll(event: Event) {
      if (event.target instanceof Node && ref.current?.contains(event.target)) return
      close(false)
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
  }, [close])

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
    const index = buttons.findIndex(button => button === document.activeElement)
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      act(props.onSelectAll)
      return
    }
    if (event.key === 'Delete' && props.canManage && !event.repeat) {
      event.preventDefault()
      act(props.onDelete)
      return
    }
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault()
      close(true)
      return
    }
    const next = event.key === 'ArrowDown' ? (index + 1) % buttons.length
      : event.key === 'ArrowUp' ? (index <= 0 ? buttons.length - 1 : index - 1)
      : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : -1
    if (next >= 0) {
      event.preventDefault()
      buttons[next]?.focus()
    }
  }

  function act(action: () => void) {
    close(true)
    action()
  }

  const items = [
    { label: 'Edit vocabulary', Icon: Pencil, disabled: props.count !== 1 || !props.canManage, action: props.onEdit },
    { label: 'Organize vocabulary', Icon: FolderPlus, disabled: !props.canManage, action: props.onOrganize },
    { label: 'Remove from folder', Icon: FolderMinus, disabled: !props.canManage, action: props.onRemove },
    { label: 'Select all displayed', Icon: CheckSquare, action: props.onSelectAll, shortcut: 'Ctrl+A' },
    { label: 'Clear selection', Icon: X, action: props.onClear, shortcut: 'Esc' },
    { label: 'Delete selected', Icon: Trash2, disabled: !props.canManage, action: props.onDelete, shortcut: 'Del', danger: true }
  ]

  return createPortal(
    <div ref={ref} className="vocab-context-menu" role="menu" aria-label={`Vocabulary actions for ${props.count} selected words`}
      style={{ left: props.x, top: props.y }} onKeyDown={keyDown} onContextMenu={event => event.preventDefault()}>
      <div className="vocab-context-heading" role="presentation">{props.count} selected</div>
      {items.map(({ label, Icon, disabled, action, shortcut, danger }, index) => (
        <button key={label} type="button" role="menuitem" tabIndex={-1} disabled={disabled}
          className={`${danger ? 'vocab-context-danger' : ''}${index === 3 || danger ? ' vocab-context-divider' : ''}`}
          onClick={() => act(action)}>
          <Icon size={15} aria-hidden="true" /><span>{label}</span>
          {shortcut && <small>{shortcut}</small>}
        </button>
      ))}
    </div>, document.body
  )
}
