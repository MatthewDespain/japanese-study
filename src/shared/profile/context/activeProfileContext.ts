import { createContext, useContext } from 'react'
import type { ActiveProfile } from '../domain/profileTypes'

export const ActiveProfileContext = createContext<Readonly<ActiveProfile> | null>(null)

/** No implicit fallback: all application routes are hosted under the provider. */
export function useActiveProfile(): Readonly<ActiveProfile> {
  const profile = useContext(ActiveProfileContext)
  if (!profile) throw new Error('An active profile provider is required.')
  return profile
}
