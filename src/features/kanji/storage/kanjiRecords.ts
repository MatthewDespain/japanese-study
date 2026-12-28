import type { KanjiEntry } from '../types/kanji'
import { validateKanjiEntry } from '../domain/kanjiValidation'
import type { EntryRecord, RepositoryRecords, StudySettingsRecord, MembershipRecord } from '../../../shared/storage/repository/contracts'
import { RepositoryError } from '../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../shared/storage/repository/indexeddb/requestDigest'
import { createSm2Card, recallCardId, sm2HistoryCount, validateStoredSm2Cards, validateVersionedStudySettings } from '../../../shared/storage/repository/sm2Records'
import type { Sm2CardRecord } from '../../../shared/storage/repository/sm2Records'
import type { FolderNode } from '../../../shared/folders/types'

export type KanjiEntryRecord=KanjiEntry & EntryRecord
export const KANJI_RECALL_DIRECTIONS=['english-recall','japanese-recall'] as const
export type KanjiRecallDirection=typeof KANJI_RECALL_DIRECTIONS[number]
export type KanjiCardRecord=Sm2CardRecord<KanjiRecallDirection>
export interface KanjiSettingsRecord extends StudySettingsRecord { kanjiVersion:1 }
export interface KanjiRepositoryRecords extends RepositoryRecords<KanjiEntryRecord,KanjiCardRecord> {
  settings:KanjiSettingsRecord
}
export const KANJI_SETTINGS:KanjiSettingsRecord={id:'study',kanjiVersion:1}

export function kanjiCardId(entryId:string,direction:KanjiRecallDirection) {return recallCardId(entryId,direction)}
export function kanjiHistoryCount(card:KanjiCardRecord) {return sm2HistoryCount(card)}
export function createKanjiCard(entryId:string,direction:KanjiRecallDirection,now:number,position:number):KanjiCardRecord {
  return createSm2Card(entryId,direction,now,position)
}
export function validateStoredKanjiEntry(record:KanjiEntryRecord) {
  const result=validateKanjiEntry(record)
  if(!result.ok||!Number.isSafeInteger(record.position)||record.position<0||
    !Number.isFinite(new Date(record.createdAt).getTime())||!Number.isFinite(new Date(record.updatedAt).getTime())||
    canonicalJson({...result.value,position:record.position})!==canonicalJson(record))
    throw new RepositoryError('corrupt','Invalid or noncanonical Kanji entry: '+record?.id)
}
export function validateStoredKanjiSettings(settings:KanjiSettingsRecord) {
  validateVersionedStudySettings(settings,'kanjiVersion','Kanji')
}
export function validateStoredKanjiCards(entries:readonly KanjiEntryRecord[],cards:readonly KanjiCardRecord[]) {
  validateStoredSm2Cards(entries,cards,KANJI_RECALL_DIRECTIONS,'Kanji')
}
/** Called after shared projection verifies IDs, destinations and positions. */
export function validateKanjiAcademicMemberships(nodes:readonly FolderNode[],memberships:readonly MembershipRecord[]) {
  const lessons=new Set(nodes.filter(node=>node.type==='lesson').map(node=>node.id))
  const assigned=new Set<string>()
  for(const membership of memberships)if(lessons.has(membership.folderId)){
    if(assigned.has(membership.entryId))throw new RepositoryError('corrupt','Kanji entry has multiple academic lessons.')
    assigned.add(membership.entryId)
  }
}
