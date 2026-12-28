import { createKanjiCard, kanjiCardId, kanjiHistoryCount, validateStoredKanjiCards, validateStoredKanjiEntry, validateStoredKanjiSettings, KANJI_SETTINGS } from '../kanjiRecords'
import type { KanjiCardRecord, KanjiEntryRecord } from '../kanjiRecords'
import { kanjiReviewEventId, validateKanjiEvent, validateKanjiHistoryTail, validateKanjiReviewHistory } from '../kanjiReviewHistory'
import { DEFAULT_SM2_CONFIG, getScheduler } from '../../../../shared/study/scheduling'
import type { ReviewHistoryRecord } from '../../../../shared/storage/repository/contracts'
import { encodeReviewHistory, decodeReviewHistory } from '../../../../shared/storage/repository/indexeddb/reviewCodec'

export function runKanjiRecordTests(){
  let passed=0,failed=0
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error(label)}}
  const accepts=(fn:()=>unknown)=>{try{fn();return true}catch{return false}}
  const rejects=(fn:()=>unknown)=>!accepts(fn)
  const now=1798000000000
  const entry:KanjiEntryRecord={id:'entry:1',character:'生',meaning:'Life',onyomi:['セイ'],kunyomi:['なま'],createdAt:now,updatedAt:now,position:4}
  const english=createKanjiCard(entry.id,'english-recall',now,9)
  const japanese=createKanjiCard(entry.id,'japanese-recall',now,10)
  const cards=[english,japanese]
  const validate=(next:readonly KanjiCardRecord[])=>validateStoredKanjiCards([entry],next)
  check('Canonical entry record accepted',accepts(()=>validateStoredKanjiEntry(entry)))
  check('Unexpected embedded references rejected',rejects(()=>validateStoredKanjiEntry({...entry,strokeCount:5} as KanjiEntryRecord)))
  check('Invalid position rejected',rejects(()=>validateStoredKanjiEntry({...entry,position:-1})))
  check('Out of range stored timestamp rejected',rejects(()=>validateStoredKanjiEntry({...entry,updatedAt:Number.MAX_SAFE_INTEGER})))
  check('Settings marker accepted',accepts(()=>validateStoredKanjiSettings(KANJI_SETTINGS)))
  check('Daily limits accepted',accepts(()=>validateStoredKanjiSettings({...KANJI_SETTINGS,dailyLimits:{newCards:10,reviewCards:50}})))
  check('Negative daily limits rejected',rejects(()=>validateStoredKanjiSettings({...KANJI_SETTINGS,dailyLimits:{newCards:-1,reviewCards:50}})))
  check('Unrecognized settings rejected',rejects(()=>validateStoredKanjiSettings({...KANJI_SETTINGS,grammarVersion:1} as typeof KANJI_SETTINGS)))
  check('Both valid recall cards',accepts(()=>validate(cards)))
  check('Different stable IDs',english.id!==japanese.id&&english.id===kanjiCardId(entry.id,'english-recall'))
  check('New history count zero',kanjiHistoryCount(english)===0)
  check('Missing sibling rejected',rejects(()=>validate([english])))
  check('Duplicate direction rejected',rejects(()=>validate([english,{...english,position:10}])))
  check('Duplicate card position rejected',rejects(()=>validate([english,{...japanese,position:9}])))
  check('Unexpected direction rejected',rejects(()=>validate([english,{...japanese,direction:'onyomi-recall'} as unknown as KanjiCardRecord])))
  check('Invalid card ID rejected',rejects(()=>validate([{...english,id:'wrong'},japanese])))
  check('Orphan card rejected',rejects(()=>validate([{...english,entryId:'missing'},japanese])))
  check('Unknown scheduler version rejected',rejects(()=>validate([{...english,schedulerVersion:2} as unknown as KanjiCardRecord,japanese])))
  check('Invalid ease rejected',rejects(()=>validate([{...english,scheduling:{...english.scheduling,easeFactor:4}},japanese])))
  check('Invalid due date rejected',rejects(()=>validate([{...english,dueAt:NaN},japanese])))
  check('Invalid metadata rejected',rejects(()=>validate([{...english,flagged:1} as unknown as KanjiCardRecord,japanese])))
  const duplicatedDueAt={...english,scheduling:{...english.scheduling,dueAt:now}}
  check('No duplicate due date inside scheduling',rejects(()=>validate([duplicatedDueAt,japanese])))
  check('Empty history for new cards accepted',accepts(()=>validateKanjiReviewHistory(cards,[])))
  const {dueAt,...scheduling}=getScheduler('sm2').rate({...english.scheduling,dueAt:english.dueAt},'good',{now,seed:english.id},DEFAULT_SM2_CONFIG).state
  const rated={...english,dueAt,scheduling}
  const event:ReviewHistoryRecord={id:kanjiReviewEventId(english.id,0),cardId:english.id,sequence:0,timestamp:now,rating:'good',mode:'scheduled',intervalBefore:0,intervalAfter:scheduling.intervalMinutes,stageBefore:'new',stageAfter:scheduling.stage,schedulerId:'sm2',schedulerVersion:1}
  check('Rating affects only one card',rated.scheduling.reviewCount===1&&japanese.scheduling.reviewCount===0)
  check('Valid rated record',accepts(()=>validate([rated,japanese])))
  check('Valid history sequence and tail',accepts(()=>validateKanjiReviewHistory([rated,japanese],[event])))
  check('Compact codec round trip',accepts(()=>validateKanjiEvent(decodeReviewHistory(event.id,encodeReviewHistory(event)),english.id,0)))
  check('Missing event rejected',rejects(()=>validateKanjiReviewHistory([rated,japanese],[])))
  check('Extra event for new card rejected',rejects(()=>validateKanjiReviewHistory(cards,[event])))
  check('Incorrect event ID rejected',rejects(()=>validateKanjiEvent({...event,id:'wrong'},english.id,0)))
  check('Unscheduled practice event rejected',rejects(()=>validateKanjiEvent({...event,mode:'extra'},english.id,0)))
  check('Inconsistent due date rejected',rejects(()=>validateKanjiHistoryTail({...rated,dueAt:rated.dueAt+1},event)))
  check('Orphan event rejected',rejects(()=>validateKanjiReviewHistory([rated,japanese],[{...event,cardId:'missing'}])))
  check('Lifetime offset survives manual reset',accepts(()=>validateKanjiReviewHistory([{...english,dueAt:now+1,lastResetAt:now+1,historySequenceOffset:1},japanese],[event])))
  return {passed,failed}
}
