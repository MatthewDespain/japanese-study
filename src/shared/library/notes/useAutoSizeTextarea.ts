import { useLayoutEffect } from 'react'
import type { RefObject } from 'react'
export function useAutoSizeTextarea(ref: RefObject<HTMLTextAreaElement | null>, value: string, extraLines: number) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    let width = el.clientWidth
    const resize = () => {
      el.style.height = 'auto'
      const style = getComputedStyle(el)
      el.style.height = (el.scrollHeight + extraLines * parseFloat(style.lineHeight) + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)) + 'px'
    }
    resize()
    const observer = new ResizeObserver(() => {
      if (width !== el.clientWidth) { width = el.clientWidth; resize() }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [value, ref, extraLines])
}

