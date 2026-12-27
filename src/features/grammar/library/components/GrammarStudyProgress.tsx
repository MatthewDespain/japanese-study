import type { StudyProgressManagement } from '../../../../shared/study/components/StudyProgressDialog'
import StudyProgressDialog from '../../../../shared/study/components/StudyProgressDialog'
import { projectProgressCards, formatStudyDateAdded } from '../../../../shared/study/metadata/studyProgress'
import InlineFuriganaText from '../../../../shared/japanese/InlineFuriganaText'
import type { GrammarEntry } from '../../types/grammar'
import type { GrammarCardRecord } from '../../storage/grammarRecords'

/** Reset is intentionally not exposed until Grammar reset semantics are approved. */
export default function GrammarStudyProgress({ entry, cards, onClose, management, disabled }: {
  entry: GrammarEntry
  cards: readonly GrammarCardRecord[]
  onClose: () => void
  management?: Pick<StudyProgressManagement,'onFlag'|'onSuspend'>
  disabled?: boolean
}) {
  return <StudyProgressDialog {...(management ?? {})} disabled={disabled} onClose={onClose} dateAdded={formatStudyDateAdded(entry.createdAt)}
    cards={projectProgressCards(entry.id,cards,card=>card.entryId,card=>card.scheduling.intervalMinutes)}
    entry={<><strong lang="ja"><InlineFuriganaText text={entry.grammar}/></strong><span><InlineFuriganaText text={entry.meaning}/></span></>}/>
}
