import type { StudyAdapter } from '../../../../shared/study/types/study'
import { isCardSuspended } from '../../../../shared/study/metadata/cardMetadata'
import type { KanjiEntryRecord, KanjiCardRecord, KanjiRecallDirection } from '../../storage/kanjiRecords'

/** Kanji records are already persisted independently; no card construction here. */
export const kanjiStudyAdapter: StudyAdapter<KanjiEntryRecord, KanjiCardRecord, KanjiRecallDirection> = {
  getEntryId: entry => entry.id,
  getCardId: card => card.id,
  getCardEntryId: card => card.entryId,
  getDirection: card => card.direction,
  getDueAt: card => card.dueAt,
  isSuspended: isCardSuspended,
}
