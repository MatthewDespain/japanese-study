import { useEffect, useState } from 'react'

export function blocksStudyKey(event: Pick<KeyboardEvent, 'defaultPrevented' | 'repeat' | 'isComposing' | 'keyCode'>, modalOpen: boolean): boolean {
  return modalOpen || event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229
}

/** Space belongs to the active flashcard, except while editing text or using a modal/menu. */
export function shouldHandleFlashcardSpace(event: Pick<KeyboardEvent, 'key' | 'defaultPrevented' | 'isComposing' | 'keyCode' | 'ctrlKey' | 'altKey' | 'metaKey'>, active: boolean, modalOpen: boolean, editing: boolean): boolean {
  return active && event.key === ' ' && !modalOpen && !editing && !event.defaultPrevented && !event.isComposing && event.keyCode !== 229 && !event.ctrlKey && !event.altKey && !event.metaKey
}

/** Interactive answer details may own their focused keyboard controls (e.g. stroke playback). */
function isLocalStudyControl(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('[data-study-local-keys] button, [data-study-local-keys] input, [data-study-local-keys] select, [data-study-local-keys] a')
}

export function useStudyKeyboard(actions: { toggle?: () => void; previous?: () => void; next?: () => void; shuffle?: () => void; fullscreen: () => void; exitFullscreen?: () => void; choose?: (index: number, at: number) => void; undo?: () => void }) {
  const [modifiers, setModifiers] = useState({ shift: false, control: false })
  useEffect(() => {
    const clear = () => setModifiers({ shift: false, control: false })
    function captureSpace(event: KeyboardEvent) {
      if (event.key !== ' ') return
      // Check the document, not only the event target (focus can temporarily be on body).
      const modalOpen = !!document.querySelector('dialog[open], [aria-modal="true"]')
      const target = event.target
      if (isLocalStudyControl(target)) return
      const editing = target instanceof Element && !!target.closest('textarea, input:not([type]), input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]), [contenteditable]:not([contenteditable="false"]), [role="menu"], [role="menuitem"]')
      if (shouldHandleFlashcardSpace(event, !!actions.toggle, modalOpen, editing)) {
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) actions.toggle?.()
        return
      }
    }
    function down(event: KeyboardEvent) {
      if (event.key === 'Shift' || event.key === 'Control') { setModifiers({ shift: event.shiftKey, control: event.ctrlKey }); return }
      const modalOpen = !!document.querySelector('dialog[open], [aria-modal="true"]')
      const target = event.target
      if (blocksStudyKey(event, modalOpen)) return
      if (event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === 'z' && actions.undo && !(event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable]'))) { event.preventDefault(); actions.undo(); return }
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (target instanceof Element && target.closest('input,textarea,select,a,[contenteditable],[role="separator"],[role="checkbox"],[role="menuitem"]')) return
      if (event.key !== 'Escape' && isLocalStudyControl(target)) return
      if (event.shiftKey) return
      // Preserve keyboard activation of management controls and settings.
      if (event.key === 'Enter' && target instanceof Element && target.closest('button:not([data-study-navigation]):not(.study-flashcard):not(.study-show-answer):not(.study-mcq-option:disabled)')) return
      if (actions.choose && /^[1-4]$/.test(event.key)) { event.preventDefault(); actions.choose(Number(event.key)-1, Date.now()); return }
      const action = ({ ArrowLeft: actions.previous, ArrowRight: actions.next, Enter: actions.next, s: actions.shuffle, f: actions.fullscreen, Escape: actions.exitFullscreen } as Record<string, (() => void) | undefined>)[event.key]
      if (action) { event.preventDefault(); action() }
    }
    function up(event: KeyboardEvent) { if (event.key === 'Shift' || event.key === 'Control') setModifiers({ shift: event.shiftKey, control: event.ctrlKey }) }
    window.addEventListener('keydown', captureSpace, true); window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', clear)
    return () => { window.removeEventListener('keydown', captureSpace, true); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear) }
  }, [actions])
  return modifiers
}
