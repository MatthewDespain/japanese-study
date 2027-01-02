import { useState } from 'react'
import { preferenceStorage } from '../../settings/integration/preferenceBridge'
import { readStudyPreferences, writeStudyPreferences } from '../engine/preferences'

export function useStudyPreferences<T>(key: string, normalize: (raw: unknown) => T) {
  const [preferences, setPreferences] = useState(() => {
    try { return readStudyPreferences(preferenceStorage, key, normalize) } catch { return normalize(null) }
  })
  const [storageError, setStorageError] = useState(false)
  function update(value: T) {
    const next = normalize(value)
    setPreferences(next)
    try { setStorageError(!writeStudyPreferences(preferenceStorage, key, next)) } catch { setStorageError(true) }
  }
  return { preferences, update, storageError }
}
