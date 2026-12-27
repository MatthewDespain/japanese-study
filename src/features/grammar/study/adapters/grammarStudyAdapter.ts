import type { StudyAdapter } from '../../../../shared/study/types/study'
import { isCardSuspended } from '../../../../shared/study/metadata/cardMetadata'
import type { GrammarEntryRecord, GrammarCardRecord, GrammarRecallDirection } from '../../storage/grammarRecords'

/** Grammar records are already persisted independently; no card construction here. */
export const grammarStudyAdapter: StudyAdapter<GrammarEntryRecord, GrammarCardRecord, GrammarRecallDirection> = {
  getEntryId: entry => entry.id,
  getCardId: card => card.id,
  getCardEntryId: card => card.entryId,
  getDirection: card => card.direction,
  getDueAt: card => card.dueAt,
  isSuspended: isCardSuspended,
}
