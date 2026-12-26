import StudyProgressDialog from '../../../../shared/study/components/StudyProgressDialog'
import { projectProgressCards, formatStudyDateAdded } from '../../../../shared/study/metadata/studyProgress'
import InlineFuriganaText from '../../../../shared/japanese/InlineFuriganaText'
import type { GrammarEntry } from '../../types/grammar'
import type { GrammarCardRecord } from '../../storage/grammarRecords'

/** Use existing scheduling data without exposing unimplemented Grammar mutations. */
export default function GrammarStudyProgress({ entry, cards, onClose }: {
  entry: GrammarEntry
  cards: readonly GrammarCardRecord[]
  onClose: () => void
}) {
  return <StudyProgressDialog onClose={onClose} dateAdded={formatStudyDateAdded(entry.createdAt)}
    cards={projectProgressCards(entry.id,cards,card=>card.entryId,card=>card.scheduling.intervalMinutes)}
    entry={<><strong lang="ja"><InlineFuriganaText text={entry.grammar}/></strong><span><InlineFuriganaText text={entry.meaning}/></span></>}/>
}
