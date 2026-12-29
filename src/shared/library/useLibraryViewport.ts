import { useLayoutEffect, useState } from 'react'
import { libraryViewStorage, normalizeLibraryRowHeight, normalizeLibraryScroll, viewportPreferenceKey, viewportPreferenceStore } from './libraryViewportPreferences'
import type { LibraryModule } from './libraryViewportPreferences'

export function usePersistentLibraryRowHeight(module: LibraryModule) {
  const key = viewportPreferenceKey(module, 'row-height')
  const [height, setHeight] = useState(() => viewportPreferenceStore.read(key, normalizeLibraryRowHeight, libraryViewStorage(true)))
  function update(value: number) {
    const next = normalizeLibraryRowHeight(value)
    setHeight(next)
    viewportPreferenceStore.write(key, next, libraryViewStorage(true))
  }
  return [height, update] as const
}

/** The app scrolls its document. Attach only when a hydrated Library is mounted,
 * not in Practice/Review or the route's loading placeholder. Avoid sampling the
 * document after unmount: a shorter destination may already clamp its scroll. */
export function useLibraryScrollMemory(module?: LibraryModule) {
  useLayoutEffect(() => {
    if (!module) return
    const scroller = document.scrollingElement
    if (!scroller) return
    const key = viewportPreferenceKey(module, 'scroll')
    const storage = libraryViewStorage(false)
    const desired = viewportPreferenceStore.read(key, normalizeLibraryScroll, storage)
    scroller.scrollTop = desired
    let last = scroller.scrollTop
    let timer: number | undefined
    const flush = () => {
      if (timer !== undefined) window.clearTimeout(timer)
      timer = undefined
      viewportPreferenceStore.write(key, last, storage)
    }
    const onScroll = () => {
      last = normalizeLibraryScroll(scroller.scrollTop)
      if (timer !== undefined) window.clearTimeout(timer)
      timer = window.setTimeout(flush, 150)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [module])
}
