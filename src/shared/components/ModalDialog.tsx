import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { canDismissModalByEscape } from './discardEscape'

interface Props {
  title: string
  className?: string
  children: ReactNode
  onClose: () => void
  actions: ReactNode
  role?: 'dialog' | 'alertdialog'
  dismissOnEscape?: boolean
  escapeDelayMs?: number
  onEscape?: () => void
  entryForm?: {onSubmit: () => void; footerNote: ReactNode}
}

/** Shared app-styled modal. The browser handles focus trapping and restoration. */
export default function ModalDialog({ title, children, onClose, actions, role = 'dialog', dismissOnEscape = true, escapeDelayMs = 0, onEscape = onClose, entryForm, className }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const openedAt = useRef(0)
  const titleId = useId()
  const bodyId = useId()
  useEffect(() => {
    const dialog = ref.current
    const previouslyFocused = document.activeElement
    openedAt.current = performance.now()
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      if (dialog?.open) dialog.close()
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) previouslyFocused.focus()
    }
  }, [])

  return <dialog ref={ref} className={className ? "study-dialog "+className : "study-dialog"} role={role} aria-labelledby={titleId} aria-describedby={bodyId}
    onKeyDownCapture={event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      if (dismissOnEscape && canDismissModalByEscape(performance.now() - openedAt.current, escapeDelayMs, event.repeat)) onEscape()
    }}
    onClose={() => {
      const dialog = ref.current
      if (!dismissOnEscape && dialog?.isConnected && !dialog.open) dialog.showModal()
    }}
    onCancel={event => {
      event.preventDefault()
      event.stopPropagation()
      if (dismissOnEscape && canDismissModalByEscape(performance.now() - openedAt.current, escapeDelayMs, false)) onEscape()
    }}>
    <header className="study-dialog-header">
      <h2 id={titleId}>{title}</h2>
      <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20} /></button>
    </header>
    {entryForm ? <form id={bodyId} onSubmit={event=>{event.preventDefault();entryForm.onSubmit()}}>
      {children}
      <footer className="study-dialog-footer"><small className="vocab-footer-note">{entryForm.footerNote}</small><div className="study-dialog-actions">{actions}</div></footer>
    </form> : <>
      <div id={bodyId} className="app-modal-body">{children}</div>
      <footer className="study-dialog-footer"><div className="study-dialog-actions">{actions}</div></footer>
    </>}
  </dialog>
}
