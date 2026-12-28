import type { EntryRecord, StudyCardRecord, StudySettingsRecord } from './contracts'
import { RepositoryError } from './contracts'
import { DEFAULT_SM2_CONFIG, DAY_MINUTES, getScheduler } from '../../study/scheduling'
import type { Sm2State } from '../../study/scheduling'
import { validateCardMetadata } from '../../study/metadata/cardMetadata'
import { validateDailyLimits } from '../../study/scheduling/eligibility/dailyLimits'
import { orderByPosition } from './stableOrder'

export interface Sm2CardRecord<D extends string = string> extends StudyCardRecord {
  direction: D
  schedulerId: 'sm2'
  schedulerVersion: 1
  /** Indexed dueAt is stored at the top level, not twice. */
  scheduling: Omit<Sm2State,'dueAt'>
  /** Lifetime events before the current learning cycle; missing on legacy cards. */
  historySequenceOffset?: number
}
const corrupt=(message:string):never=>{throw new RepositoryError('corrupt',message)}
const int=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0
export function recallCardId(entryId:string,direction:string) {
  return JSON.stringify([entryId,direction])
}
export function sm2HistoryCount(card:Sm2CardRecord) { return (card.historySequenceOffset??0)+card.scheduling.reviewCount }
export function createSm2Card<D extends string>(entryId:string,direction:D,now:number,position:number):Sm2CardRecord<D> {
  const scheduler=getScheduler('sm2')
  const {dueAt,...scheduling}=scheduler.initialize(now,DEFAULT_SM2_CONFIG)
  return {id:recallCardId(entryId,direction),entryId,position,direction,dueAt,schedulerId:'sm2',schedulerVersion:1,scheduling}
}

export function validateVersionedStudySettings(settings:StudySettingsRecord,versionKey:string,label:string) {
  if(settings.id!=='study'||(settings as unknown as Record<string,unknown>)[versionKey]!==1||
    Object.keys(settings).some(k=>!['id',versionKey,'dailyLimits'].includes(k)))corrupt('Invalid '+label+' settings.')
  if(settings.dailyLimits!==undefined) {
    try {
      if(!settings.dailyLimits||Object.keys(settings.dailyLimits).sort().join()!=='newCards,reviewCards')throw new Error('Invalid daily limits')
      validateDailyLimits(settings.dailyLimits)
    } catch {corrupt('Invalid '+label+' daily limits.')}
  }
}

/** Version-1 SM-2 cards use the approved fixed SM-2 configuration and
 * retain a lifetime history offset after manual resets. Future scheduler/configuration versions
 * must register their own state invariants rather than reinterpret v1 data. */
export function validateStoredSm2Cards<D extends string>(entries:readonly EntryRecord[],cards:readonly Sm2CardRecord<D>[],directions:readonly D[],label:string) {
  const byEntry=new Map(entries.map(e=>[e.id,new Set<D>()]))
  for(const card of orderByPosition(cards)) {
    const dirs=byEntry.get(card.entryId), s=card.scheduling
    if(!dirs||!directions.includes(card.direction)||dirs.has(card.direction)||
      card.id!==recallCardId(card.entryId,card.direction)||card.schedulerId!=='sm2'||card.schedulerVersion!==1||
      !int(card.dueAt)||!Number.isFinite(new Date(card.dueAt).getTime())||!s||typeof s!=='object'||
      Object.keys(card).some(k=>!['id','entryId','position','direction','dueAt','schedulerId','schedulerVersion','scheduling','flagged','suspended','lastResetAt','historySequenceOffset'].includes(k))||
      Object.keys(s).sort().join()!==['easeFactor','intervalMinutes','isLeech','lapses','learningStep','recoveryDays','reviewCount','stage'].join()||
      !int(s.intervalMinutes)||!int(s.reviewCount)||
      (card.historySequenceOffset!==undefined&&(!int(card.historySequenceOffset)||!int(card.lastResetAt)))||
      (card.lastResetAt!==undefined&&(card.historySequenceOffset===undefined||(s.stage==='new'&&card.dueAt!==card.lastResetAt)))||!int(sm2HistoryCount(card))||!int(s.lapses)||s.lapses>s.reviewCount||
      s.isLeech!==(s.lapses>=DEFAULT_SM2_CONFIG.leechThreshold)||
      s.intervalMinutes>DEFAULT_SM2_CONFIG.maximumDays*DAY_MINUTES||
      !Number.isFinite(s.easeFactor)||s.easeFactor<DEFAULT_SM2_CONFIG.minimumEase||s.easeFactor>DEFAULT_SM2_CONFIG.maximumEase||
      !['new','learning','review','relearning'].includes(s.stage)||
      (s.stage==='new'?(s.intervalMinutes!==0||s.reviewCount!==0||s.lapses!==0||s.easeFactor!==DEFAULT_SM2_CONFIG.initialEase):(s.intervalMinutes<=0||s.reviewCount===0))||
      (s.stage==='learning'&&(s.lapses!==0||s.easeFactor!==DEFAULT_SM2_CONFIG.initialEase))||
      (s.stage==='review'&&s.intervalMinutes%DAY_MINUTES!==0)||
      (s.stage==='relearning'&&s.lapses===0)||
      (s.stage==='learning'?(s.learningStep!==0&&s.learningStep!==1):s.learningStep!==null)||
      (s.stage==='relearning'?(!int(s.recoveryDays)||s.recoveryDays<1||s.recoveryDays>DEFAULT_SM2_CONFIG.maximumDays):s.recoveryDays!==null))corrupt('Invalid '+label+' flashcard: '+card.id)
    try{validateCardMetadata(card)}catch{corrupt('Invalid '+label+' card metadata.')}
    dirs!.add(card.direction)
  }
  if([...byEntry.values()].some(d=>d.size!==directions.length))corrupt(label+' entry must have both recall cards.')
}
