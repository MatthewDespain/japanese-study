import { allocateStablePositions, orderByPosition } from '../../../../shared/storage/repository/stableOrder'
import type { PositionedRecord } from '../../../../shared/storage/repository/stableOrder'
import type { VocabularyMigrationRecords } from './vocabularyMigration'

const normalized = <T extends PositionedRecord>(rows: readonly T[]): T[] =>
  orderByPosition(rows).map((row,position)=>({...row,position}))

/** Portable backups encode array order, not repository position labels.
 * Normalize ONLY the four ordered stores; event sequences remain exact. */
export function normalizeVocabularyPositions(records: VocabularyMigrationRecords): VocabularyMigrationRecords {
  return {...records,entries:normalized(records.entries),cards:normalized(records.cards),folders:normalized(records.folders),folderMemberships:normalized(records.folderMemberships)}
}

/** Desired rows come from a canonical domain projection. Keep feasible old
 * labels while honoring the exact requested order, including restore/reorder. */
function align<T extends PositionedRecord>(previous:readonly T[], desired:readonly T[]): T[] {
  const rows=orderByPosition(desired), positions=allocateStablePositions(previous,rows.map(r=>r.id))
  return rows.map((row,i)=>({...row,position:positions[i]}))
}
export function alignVocabularyPositions(previous:VocabularyMigrationRecords, desired:VocabularyMigrationRecords):VocabularyMigrationRecords {
  return {...desired,entries:align(previous.entries,desired.entries),cards:align(previous.cards,desired.cards),folders:align(previous.folders,desired.folders),folderMemberships:align(previous.folderMemberships,desired.folderMemberships)}
}
