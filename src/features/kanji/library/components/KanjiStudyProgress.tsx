import StudyProgressDialog from '../../../../shared/study/components/StudyProgressDialog'
import type { StudyProgressManagement } from '../../../../shared/study/components/StudyProgressDialog'
import { formatStudyDateAdded, projectProgressCards } from '../../../../shared/study/metadata/studyProgress'
import type { KanjiEntry } from '../../types/kanji'
import type { KanjiCardRecord } from '../../storage/kanjiRecords'

export default function KanjiStudyProgress({ entry, cards, disabled, management, onClose }: {
  entry: KanjiEntry; cards: readonly KanjiCardRecord[]; disabled?: boolean; management?: StudyProgressManagement; onClose: () => void
}) {
  return <StudyProgressDialog entry={<><strong lang="ja">{entry.character}</strong><span>{entry.meaning}</span></>}
    dateAdded={formatStudyDateAdded(entry.createdAt)} cards={projectProgressCards(entry.id,cards,c=>c.entryId,c=>c.scheduling.intervalMinutes)}
    disabled={disabled} onClose={onClose} {...management}/>
}
