import { useRef, useState } from 'react'
import { createLibraryPreferenceStore, normalizeLibraryPreferences, clearedLibraryPreferences, hasLibraryPreferences } from './libraryPreferences'
import type { LibraryPreferences } from './libraryPreferences'
import type { LibrarySort } from './view'

const store = createLibraryPreferenceStore()
function browserStorage() {
  try { return window.localStorage } catch { return undefined }
}

export function useLibraryPreferences<F extends string,C extends string>(key:string, fields:readonly F[], categories:readonly C[], fallback:LibrarySort<F>, normalizeCategory?: (value: unknown) => C | undefined) {
  const normalize = (raw:unknown) => normalizeLibraryPreferences(raw,fields,categories,fallback,normalizeCategory)
  const [preferences,setPreferences] = useState(()=>store.read(key,normalize,browserStorage()))
  const current = useRef(preferences)
  /** Event handlers persist immediately; never write storage from a render/state updater. */
  function update(patch:Partial<LibraryPreferences<F,C>>) {
    const next = normalize({...current.current,...patch})
    current.current = next
    setPreferences(next)
    store.write(key,next,browserStorage())
  }
  return {preferences,update,reset:()=>update(clearedLibraryPreferences<F,C>(fallback)),hasPreferences:hasLibraryPreferences(preferences,fallback)}
}
