/** Release stray pointer focus in a Library without removing keyboard focus indicators. */
export function shouldReleaseLibrarySpace(event: Pick<KeyboardEvent, 'key' | 'defaultPrevented' | 'isComposing' | 'keyCode' | 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey'>, pointerFocus: boolean, library: boolean, protectedControl: boolean): boolean {
  return pointerFocus && library && !protectedControl && event.key === ' ' && !event.defaultPrevented && !event.isComposing && event.keyCode !== 229 && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
}

/** Escape dismisses residual control focus, without suppressing keyboard focus styles. */
export function installEscapeFocusCleanup(): () => void {
  let frame: number | null = null
  let pointerFocus = false
  function onPointerDown() {
    pointerFocus = true
    cancelPending()
  }
  function cancelPending() {
    if (frame !== null) window.cancelAnimationFrame(frame)
    frame = null
  }
  function onKeyDown(event: KeyboardEvent) {
    cancelPending()
    if (event.key === 'Tab' || event.key.startsWith('Arrow') || event.key === 'Enter' || event.key === 'F10' || event.key === 'ContextMenu') pointerFocus = false
    if (event.key === ' ') {
      const focused = document.activeElement
      if (focused instanceof HTMLElement && shouldReleaseLibrarySpace(event, pointerFocus,
        !!focused.closest('.study-controls:has(> .study-library)'),
        !!document.querySelector('dialog[open], [aria-modal="true"], [role="menu"]') || focused.isContentEditable ||
        focused.matches('textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"])'))) {
        event.preventDefault()
        event.stopPropagation()
        focused.blur()
        return
      }
    }
    if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
    // Let the Library, fullscreen shortcuts and modal handlers run first.
    // A dismissed modal may restore focus to the button that opened it.
    frame = window.requestAnimationFrame(() => {
      frame = null
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return
      const focused = document.activeElement
      if (!(focused instanceof HTMLElement) || focused === document.body) return
      // Escape must not disrupt typing, IME, or native select dropdowns.
      if (focused.isContentEditable || focused.matches('textarea, select, input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="password"], input[type="number"], input[type="tel"], input[type="url"]')) return
      focused.blur()
    })
  }
  window.addEventListener('keydown', onKeyDown, true)
  window.addEventListener('pointerdown', onPointerDown, true)
  return () => {
    cancelPending()
    window.removeEventListener('keydown', onKeyDown, true)
    window.removeEventListener('pointerdown', onPointerDown, true)
  }
}
