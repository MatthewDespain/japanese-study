import { useEffect, useState } from 'react'

export type FolderNotice = { text: string; error: boolean }
type TimedNotice = FolderNotice & { sequence: number }

export function useFolderNotice(): [TimedNotice | null, (message: FolderNotice | null) => void] {
  const [notice, setNotice] = useState<TimedNotice | null>(null)
  useEffect(() => {
    if (!notice || notice.error) return
    const timer = window.setTimeout(() => setNotice(current => current === notice ? null : current), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])
  function publish(message: FolderNotice | null) {
    setNotice(previous => message ? { ...message, sequence: (previous?.sequence ?? 0) + 1 } : null)
  }
  return [notice, publish]
}
