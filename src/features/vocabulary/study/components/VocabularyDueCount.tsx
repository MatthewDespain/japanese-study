import { useStudyClock } from '../../../../shared/study/hooks/useStudyClock'
import type { VocabularyData } from '../../types/vocab'
import { getVocabularyEligibilitySnapshot } from '../review/vocabularyEligibilitySnapshot'

/** Keep the header current without rerendering the entire Vocabulary Library. */
export default function VocabularyDueCount({ data, storageBlocked }: { data: VocabularyData; storageBlocked: boolean }) {
  const [now] = useStudyClock()
  let count: number | null = null
  let error = storageBlocked ? 'Vocabulary storage is unavailable.' : ''
  if (!storageBlocked) {
    try { count = getVocabularyEligibilitySnapshot(data, now).count }
    catch (cause) { error = cause instanceof Error ? cause.message : 'Unable to count eligible reviews.' }
  }
  return <h2 title={error || undefined} aria-label={count === null ? 'Due for review count unavailable' : `${count} cards due for review`}>{count ?? '—'}</h2>
}
