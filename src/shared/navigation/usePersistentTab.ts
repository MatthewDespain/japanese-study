import { useState } from 'react'
import { preferenceStorage } from '../settings/integration/preferenceBridge'
import { readActiveTab, writeActiveTab } from './tabStorage'

export function usePersistentTab<T extends string>(key: string, allowed: readonly T[], fallback: T) {
  const [activeTab, setActiveTab] = useState<T>(() => {
    try { return readActiveTab(preferenceStorage, key, allowed, fallback) } catch { return fallback }
  })
  function selectTab(tab: T) {
    if (!allowed.includes(tab)) return
    setActiveTab(tab)
    try { writeActiveTab(preferenceStorage, key, tab) } catch { /* Navigation remains usable without storage. */ }
  }
  return [activeTab, selectTab] as const
}
