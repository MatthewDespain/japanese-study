import { useVocabularyRepository, saveVocabularyCommand } from '../../storage/live/useVocabularyRepository'
import { AlertTriangle } from 'lucide-react'
import type { useFolders } from '../../folders/hooks/useFolders'
import type { FolderMembership } from '../../folders/types/folder'
import type { VocabularyWord } from '../../types/vocab'

type RepairFolders = Pick<ReturnType<typeof useFolders>,
  'error' | 'memberships' | 'getCurrentFolderSnapshot' | 'removeOrphanedMemberships'>

interface Props {
  words: readonly VocabularyWord[]
  getCurrentWords: () => readonly VocabularyWord[]
  folders: RepairFolders
  canRepairMemberships: boolean
  blocked: boolean
}

function countOrphans(ids: ReadonlySet<string>, memberships: readonly FolderMembership[]) {
  return memberships.filter(membership => !ids.has(membership.wordId)).length
}

export default function VocabularyFolderStorageStatus({ words, getCurrentWords, folders, canRepairMemberships, blocked }: Props) {
  const { session } = useVocabularyRepository()
  const orphanedCount = countOrphans(new Set(words.map(word => word.id)), folders.memberships)
  const canRepair = canRepairMemberships && !folders.error && !blocked

  async function repair() {
    if (!canRepair) return
    const currentWordIds = getCurrentWords().map(word => word.id)
    const currentCount = countOrphans(new Set(currentWordIds), folders.getCurrentFolderSnapshot().memberships)
    if (currentCount === 0) return
    if (!window.confirm(
      `Remove ${currentCount} orphaned folder membership(s)?\n\n` +
      'No vocabulary, flashcards, or folders will be deleted.'
    )) return
    if (!await saveVocabularyCommand(session, () => folders.removeOrphanedMemberships(currentWordIds))) {
      window.alert('Unable to repair folder memberships. No repair was confirmed. Inspect the storage error before retrying.')
    }
  }

  return (
    <>
      {folders.error && <div className="error-notice" role="alert">{folders.error}</div>}
      {canRepairMemberships && orphanedCount > 0 && (
        <div className="vocab-storage-warning">
          <AlertTriangle size={20} aria-hidden="true" />
          <div className="vocab-storage-warning-text" role="status">
            <strong>
              {orphanedCount.toLocaleString()} orphaned folder {orphanedCount === 1 ? 'membership' : 'memberships'} detected
            </strong>
            <p>
              Some folder memberships reference vocabulary that no longer exists.
              Repairing them will not delete vocabulary, flashcards, or folders.
            </p>
            {blocked && <p>Repair is blocked until the previous storage outcome has been inspected.</p>}
          </div>
          <button type="button" className="secondary-button" disabled={!canRepair} onClick={repair}>
            Repair memberships
          </button>
        </div>
      )}
    </>
  )
}
