import type { ReactNode } from 'react'
import { LOCAL_PROFILE } from '../domain/localProfile'
import { ActiveProfileContext } from './activeProfileContext'

/** Only one local identity is supported today; no account switching or auth. */
export default function LocalProfileProvider({children}:{children:ReactNode}) {
  return <ActiveProfileContext.Provider value={LOCAL_PROFILE}>{children}</ActiveProfileContext.Provider>
}
