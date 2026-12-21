import { createContext, useContext, useSyncExternalStore } from 'react'
import type { VocabularyRepositorySession } from './vocabularyRepositorySession'

export const VocabularyRepositoryContext = createContext<VocabularyRepositorySession | null>(null)
export function useVocabularyRepository() {
  const session = useContext(VocabularyRepositoryContext)
  if (!session) throw new Error('Vocabulary repository provider missing.')
  const view = useSyncExternalStore(session.subscribe, session.getView, session.getView)
  return { session, ...view }
}

/** Boolean actions use the same durable commit boundary as compound commands. */
export async function saveVocabularyCommand(session: VocabularyRepositorySession, action: () => boolean) {
  try { return await session.run(action, result => result) }
  catch { return false }
}
