import type { GrammarEntry } from '../types/grammar'
import { validateGrammarEntry } from '../domain/grammarValidation'
import type { RepositoryRecords, EntryRecord, StudyCardRecord, StudySettingsRecord } from '../../../shared/storage/repository/contracts'
import { RepositoryError } from '../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../shared/storage/repository/indexeddb/requestDigest'
import { DEFAULT_SM2_CONFIG, DAY_MINUTES, getScheduler } from '../../../shared/study/scheduling'
import type { Sm2State } from '../../../shared/study/scheduling'
import { validateCardMetadata } from '../../../shared/study/metadata/cardMetadata'
import { validateDailyLimits } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import { orderByPosition } from '../../../shared/storage/repository/stableOrder'

export type GrammarEntryRecord = GrammarEntry & EntryRecord
export const GRAMMAR_RECALL_DIRECTIONS = ['english-recall','japanese-recall'] as const
export type GrammarRecallDirection = typeof GRAMMAR_RECALL_DIRECTIONS[number]
export interface GrammarCardRecord extends StudyCardRecord {
  direction: GrammarRecallDirection
  schedulerId: 'sm2'
  schedulerVersion: 1
  /** Indexed dueAt is stored at the top level, not twice. */
  scheduling: Omit<Sm2State,'dueAt'>
  /** Lifetime events before the current learning cycle; missing on legacy cards. */
  historySequenceOffset?: number
}
export interface GrammarSettingsRecord extends StudySettingsRecord {
  grammarVersion: 1
}
export interface GrammarRepositoryRecords extends RepositoryRecords<GrammarEntryRecord,GrammarCardRecord> {
  settings: GrammarSettingsRecord
}
export const GRAMMAR_SETTINGS: GrammarSettingsRecord = {id:'study',grammarVersion:1}
const corrupt=(message:string):never=>{throw new RepositoryError('corrupt',message)}
const int=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0
export function grammarCardId(entryId:string,direction:GrammarRecallDirection) {
  return JSON.stringify([entryId,direction])
}
export function grammarHistoryCount(card:GrammarCardRecord) { return (card.historySequenceOffset??0)+card.scheduling.reviewCount }
export function createGrammarCard(entryId:string,direction:GrammarRecallDirection,now:number,position:number):GrammarCardRecord {
  const scheduler=getScheduler('sm2')
  const {dueAt,...scheduling}=scheduler.initialize(now,DEFAULT_SM2_CONFIG)
  return {id:grammarCardId(entryId,direction),entryId,position,direction,dueAt,schedulerId:'sm2',schedulerVersion:1,scheduling}
}

export function validateStoredGrammarEntry(record:GrammarEntryRecord) {
  const result=validateGrammarEntry(record)
  if(!result.ok||!int(record.position)||canonicalJson({...result.value,position:record.position})!==canonicalJson(record))corrupt('Invalid or noncanonical Grammar entry: '+record.id)
}

export function validateStoredGrammarSettings(settings:GrammarSettingsRecord) {
  if(settings.id!=='study'||settings.grammarVersion!==1||
    Object.keys(settings).some(k=>!['id','grammarVersion','dailyLimits'].includes(k)))corrupt('Invalid Grammar settings.')
  if(settings.dailyLimits!==undefined) {
    try {
      if(!settings.dailyLimits||Object.keys(settings.dailyLimits).sort().join()!=='newCards,reviewCards')throw new Error('Invalid daily limits')
      validateDailyLimits(settings.dailyLimits)
    } catch {corrupt('Invalid Grammar daily limits.')}
  }
}

/** Version-1 Grammar cards use the approved fixed SM-2 configuration and
 * retain a lifetime history offset after manual resets. Future scheduler/configuration versions
 * must register their own state invariants rather than reinterpret v1 data. */
export function validateStoredGrammarCards(entries:readonly GrammarEntryRecord[],cards:readonly GrammarCardRecord[]) {
  const byEntry=new Map(entries.map(e=>[e.id,new Set<GrammarRecallDirection>()]))
  for(const card of orderByPosition(cards)) {
    const dirs=byEntry.get(card.entryId), s=card.scheduling
    if(!dirs||!GRAMMAR_RECALL_DIRECTIONS.includes(card.direction)||dirs.has(card.direction)||
      card.id!==grammarCardId(card.entryId,card.direction)||card.schedulerId!=='sm2'||card.schedulerVersion!==1||
      !int(card.dueAt)||!Number.isFinite(new Date(card.dueAt).getTime())||!s||typeof s!=='object'||
      Object.keys(card).some(k=>!['id','entryId','position','direction','dueAt','schedulerId','schedulerVersion','scheduling','flagged','suspended','lastResetAt','historySequenceOffset'].includes(k))||
      Object.keys(s).sort().join()!==['easeFactor','intervalMinutes','isLeech','lapses','learningStep','recoveryDays','reviewCount','stage'].join()||
      !int(s.intervalMinutes)||!int(s.reviewCount)||
      (card.historySequenceOffset!==undefined&&(!int(card.historySequenceOffset)||!int(card.lastResetAt)))||
      (card.lastResetAt!==undefined&&(card.historySequenceOffset===undefined||(s.stage==='new'&&card.dueAt!==card.lastResetAt)))||!int(grammarHistoryCount(card))||!int(s.lapses)||s.lapses>s.reviewCount||
      s.isLeech!==(s.lapses>=DEFAULT_SM2_CONFIG.leechThreshold)||
      s.intervalMinutes>DEFAULT_SM2_CONFIG.maximumDays*DAY_MINUTES||
      !Number.isFinite(s.easeFactor)||s.easeFactor<DEFAULT_SM2_CONFIG.minimumEase||s.easeFactor>DEFAULT_SM2_CONFIG.maximumEase||
      !['new','learning','review','relearning'].includes(s.stage)||
      (s.stage==='new'?(s.intervalMinutes!==0||s.reviewCount!==0||s.lapses!==0||s.easeFactor!==DEFAULT_SM2_CONFIG.initialEase):(s.intervalMinutes<=0||s.reviewCount===0))||
      (s.stage==='learning'&&(s.lapses!==0||s.easeFactor!==DEFAULT_SM2_CONFIG.initialEase))||
      (s.stage==='review'&&s.intervalMinutes%DAY_MINUTES!==0)||
      (s.stage==='relearning'&&s.lapses===0)||
      (s.stage==='learning'?(s.learningStep!==0&&s.learningStep!==1):s.learningStep!==null)||
      (s.stage==='relearning'?(!int(s.recoveryDays)||s.recoveryDays<1||s.recoveryDays>DEFAULT_SM2_CONFIG.maximumDays):s.recoveryDays!==null))corrupt('Invalid Grammar flashcard: '+card.id)
    try{validateCardMetadata(card)}catch{corrupt('Invalid Grammar card metadata.')}
    dirs!.add(card.direction)
  }
  if([...byEntry.values()].some(d=>d.size!==GRAMMAR_RECALL_DIRECTIONS.length))corrupt('Grammar entry must have both recall cards.')
}
