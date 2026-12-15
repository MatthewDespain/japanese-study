import { useState } from 'react'
import { readActiveTab, writeActiveTab } from './tabStorage'

export function usePersistentTab<T extends string>(key: string, allowed: readonly T[], fallback: T) {
  const [activeTab, setActiveTab] = useState<T>(() => {
    try { return readActiveTab(window.localStorage, key, allowed, fallback) } catch { return fallback }
  })
  function selectTab(tab: T) {
    if (!allowed.includes(tab)) return
    setActiveTab(tab)
    try { writeActiveTab(window.localStorage, key, tab) } catch { /* Navigation remains usable without storage. */ }
  }
  return [activeTab, selectTab] as const
}
