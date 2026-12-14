import { useState } from 'react'
import { readStudyPreferences, writeStudyPreferences } from '../engine/preferences'

export function useStudyPreferences<T>(key: string, normalize: (raw: unknown) => T) {
  const [preferences, setPreferences] = useState(() => {
    try { return readStudyPreferences(window.localStorage, key, normalize) } catch { return normalize(null) }
  })
  const [storageError, setStorageError] = useState(false)
  function update(value: T) {
    const next = normalize(value)
    setPreferences(next)
    try { setStorageError(!writeStudyPreferences(window.localStorage, key, next)) } catch { setStorageError(true) }
  }
  return { preferences, update, storageError }
}
