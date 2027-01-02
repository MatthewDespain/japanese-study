import type { ActiveProfile } from './profileTypes'
import { validateActiveProfile } from './profileValidation'

/** Stable legacy location; never generate a new collection on first startup. */
export const LOCAL_USER_ID = 'local-user'
export const LOCAL_COLLECTION_ID = 'local-user'
export const LOCAL_PROFILE: Readonly<ActiveProfile> = Object.freeze({
  userId: LOCAL_USER_ID, collectionId: LOCAL_COLLECTION_ID, mode: 'local'
})

/** Legacy IndexedDB activation and retained LocalStorage data are bound to this
 * one local collection. Do not allow a future account to enter those paths. */
export function requireLocalProfile(value: unknown): Readonly<ActiveProfile> {
  const profile = validateActiveProfile(value)
  if (profile.mode !== 'local' || profile.userId !== LOCAL_USER_ID || profile.collectionId !== LOCAL_COLLECTION_ID)
    throw new Error('This storage operation requires the existing local profile. Hosted account storage is not available.')
  return LOCAL_PROFILE
}
