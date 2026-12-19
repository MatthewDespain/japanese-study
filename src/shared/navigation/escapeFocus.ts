/** Escape dismisses residual control focus, without suppressing keyboard focus styles. */
export function installEscapeFocusCleanup(): () => void {
  let frame: number | null = null
  function cancelPending() {
    if (frame !== null) window.cancelAnimationFrame(frame)
    frame = null
  }
  function onKeyDown(event: KeyboardEvent) {
    cancelPending()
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
  window.addEventListener('pointerdown', cancelPending, true)
  return () => {
    cancelPending()
    window.removeEventListener('keydown', onKeyDown, true)
    window.removeEventListener('pointerdown', cancelPending, true)
  }
}
