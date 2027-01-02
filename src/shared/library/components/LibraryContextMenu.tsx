import { layoutPixels } from '../../settings/appearance/appearanceRuntime'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { KeyboardEvent } from 'react'
import type { LucideIcon } from 'lucide-react'

export interface LibraryMenuAction {
  label: string
  icon: LucideIcon
  onSelect: () => void
  disabled?: boolean
  shortcut?: string
  matchesShortcut?: (event: KeyboardEvent<HTMLDivElement>) => boolean
  divider?: boolean
  danger?: boolean
}

interface LibraryContextMenuProps {
  x: number
  y: number
  label: string
  heading: string
  actions: readonly LibraryMenuAction[]
  onClose: (restoreFocus: boolean) => void
}

export default function LibraryContextMenu({ x, y, label, heading, actions, onClose }: LibraryContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const menu = ref.current
    if (!menu) return
    const rect = menu.getBoundingClientRect()
    menu.style.left = `${layoutPixels(Math.max(8, Math.min(x, window.innerWidth - rect.width - 8)))}px`
    menu.style.top = `${layoutPixels(Math.max(8, Math.min(y, window.innerHeight - rect.height - 8)))}px`
    menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
  }, [x, y])

  useEffect(() => {
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) onClose(false)
    }
    function scroll(event: Event) {
      if (event.target instanceof Node && ref.current?.contains(event.target)) return
      onClose(false)
    }
    function resize() { onClose(true) }
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', resize)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', resize)
    }
  }, [onClose])

  function activate(action: LibraryMenuAction) {
    onClose(true)
    action.onSelect()
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    const action = actions.find(item => !item.disabled && item.matchesShortcut?.(event))
    if (action) {
      event.preventDefault()
      activate(action)
      return
    }
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault()
      onClose(true)
      return
    }
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
    const index = buttons.findIndex(button => button === document.activeElement)
    const next = event.key === 'ArrowDown' ? (index + 1) % buttons.length
      : event.key === 'ArrowUp' ? (index <= 0 ? buttons.length - 1 : index - 1)
      : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : -1
    if (next >= 0) {
      event.preventDefault()
      buttons[next]?.focus()
    }
  }

  return createPortal(
    <div ref={ref} className="context-menu" role="menu" aria-label={label}
      style={{ left: x, top: y }} onKeyDown={keyDown} onContextMenu={event => event.preventDefault()}>
      <div className="context-menu-heading" role="presentation">{heading}</div>
      {actions.map(action => {
        const Icon = action.icon
        const className = [action.danger && 'context-menu-danger', action.divider && 'context-menu-divider'].filter(Boolean).join(' ')
        return (
          <button key={action.label} type="button" role="menuitem" tabIndex={-1} disabled={action.disabled}
            className={className} onClick={() => activate(action)}>
            <Icon size={15} aria-hidden="true" /><span>{action.label}</span>
            {action.shortcut && <small>{action.shortcut}</small>}
          </button>
        )
      })}
    </div>, document.body
  )
}
