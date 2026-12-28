import type { GrammarEntry } from '../types/grammar'
import { validateGrammarEntry } from '../domain/grammarValidation'
import type { RepositoryRecords, EntryRecord, StudySettingsRecord } from '../../../shared/storage/repository/contracts'
import { RepositoryError } from '../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../shared/storage/repository/indexeddb/requestDigest'
import { createSm2Card, recallCardId, sm2HistoryCount, validateStoredSm2Cards, validateVersionedStudySettings } from '../../../shared/storage/repository/sm2Records'
import type { Sm2CardRecord } from '../../../shared/storage/repository/sm2Records'

export type GrammarEntryRecord = GrammarEntry & EntryRecord
export const GRAMMAR_RECALL_DIRECTIONS = ['english-recall','japanese-recall'] as const
export type GrammarRecallDirection = typeof GRAMMAR_RECALL_DIRECTIONS[number]
export type GrammarCardRecord = Sm2CardRecord<GrammarRecallDirection>
export interface GrammarSettingsRecord extends StudySettingsRecord {
  grammarVersion: 1
}
export interface GrammarRepositoryRecords extends RepositoryRecords<GrammarEntryRecord,GrammarCardRecord> {
  settings: GrammarSettingsRecord
}
export const GRAMMAR_SETTINGS: GrammarSettingsRecord = {id:'study',grammarVersion:1}
export function grammarCardId(entryId:string,direction:GrammarRecallDirection) { return recallCardId(entryId,direction) }
export function grammarHistoryCount(card:GrammarCardRecord) { return sm2HistoryCount(card) }
export function createGrammarCard(entryId:string,direction:GrammarRecallDirection,now:number,position:number):GrammarCardRecord {
  return createSm2Card(entryId,direction,now,position)
}
export function validateStoredGrammarEntry(record:GrammarEntryRecord) {
  const result=validateGrammarEntry(record)
  if(!result.ok||!Number.isSafeInteger(record.position)||record.position<0||canonicalJson({...result.value,position:record.position})!==canonicalJson(record))
    throw new RepositoryError('corrupt','Invalid or noncanonical Grammar entry: '+record.id)
}
export function validateStoredGrammarSettings(settings:GrammarSettingsRecord) {
  validateVersionedStudySettings(settings,'grammarVersion','Grammar')
}
export function validateStoredGrammarCards(entries:readonly GrammarEntryRecord[],cards:readonly GrammarCardRecord[]) {
  validateStoredSm2Cards(entries,cards,GRAMMAR_RECALL_DIRECTIONS,'Grammar')
}
