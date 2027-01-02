import { useActiveProfile } from '../../../../shared/profile/context/activeProfileContext'
import { requireLocalProfile } from '../../../../shared/profile/domain/localProfile'
import type { ActiveProfile } from '../../../../shared/profile/domain/profileTypes'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { VocabularyRepositorySession } from './vocabularyRepositorySession'
import { VocabularyRepositoryContext } from './useVocabularyRepository'

let opened: Promise<VocabularyRepositorySession | null> | null = null
async function open(activate: boolean, profile:ActiveProfile) {
  requireLocalProfile(profile)
  if (activate || !opened) opened = import('./vocabularyAuthority').then(({ openVocabularySession }) => openVocabularySession(activate,profile))
  return opened
}

type State = { kind: 'loading' | 'activation' } | { kind: 'error'; error: string } | { kind: 'ready'; session: VocabularyRepositorySession }

export default function VocabularyStorageGate({ children }: { children: ReactNode }) {
  const profile=useActiveProfile()
  const [state, setState] = useState<State>({ kind: 'loading' })
  useEffect(() => {
    let active = true
    open(false,profile).then(async session => {
      if (!active) return
      await session?.refreshOnReturn()
      if (active) setState(session ? { kind: 'ready', session } : { kind: 'activation' })
    }).catch(error => { if (active) setState({ kind: 'error', error: String(error) }) })
    return () => { active = false }
  }, [profile])
  async function activate() {
    setState({ kind: 'loading' })
    try {
      const session = await open(true,profile)
      if (!session) throw new Error('Activation did not complete.')
      setState({ kind: 'ready', session })
    } catch (error) { setState({ kind: 'error', error: String(error) }) }
  }
  if (state.kind === 'ready') return <VocabularyRepositoryContext.Provider value={state.session}>{children}</VocabularyRepositoryContext.Provider>
  return <div className="page vocab-page"><section className="card">
    <h2>Vocabulary storage</h2>
    {state.kind === 'loading' && <p role="status">Opening vocabulary database…</p>}
    {state.kind === 'activation' && <>
      <p>Vocabulary will now be saved in IndexedDB. Close all other tabs running the Japanese Study website, including older versions, before continuing.</p>
      <p>Download a fresh legacy backup before activation. The original legacy keys will be kept unchanged; after activation they will no longer reflect current study data.</p>
      <p><a href="/scripts/vocabulary-backup.html" target="_blank" rel="noreferrer">Open backup utility</a></p>
      <button type="button" className="primary-button" onClick={activate}>Activate IndexedDB</button>
      <p><a href="/scripts/vocabulary-recovery.html" target="_blank" rel="noreferrer">Restore a saved vocabulary backup</a></p>
    </>}
    {state.kind === 'error' && <><p className="error-notice" role="alert">{state.error}</p><p>No legacy fallback will be used. Keep your backup and reload to retry opening the database.</p><p><a href="/scripts/vocabulary-recovery.html" target="_blank" rel="noreferrer">Open Vocabulary recovery utility</a></p><p><a href="/scripts/shared-folder-migration.html">Open shared folder activation and recovery utility</a></p><button className="secondary-button" onClick={() => window.location.reload()}>Reload</button></>}
  </section></div>
}
