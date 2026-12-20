import { countEligibleVocabularyReviews, applyVocabularyReview, dailyReviewUsage, eligibleVocabularyReviews, previewVocabularyReview, undoVocabularyReview, vocabularySchedulingState } from '../review/vocabularyReview'
import { createCard } from '../../flashcards/spacedRepetition'
import type { VocabularyCard, VocabularyData, VocabularyWord } from '../../types/vocab'
import { localReviewDay, validateDailyLimits } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import { DAY_MINUTES, MINUTE_MS } from '../../../../shared/study/scheduling'

export function runVocabularyReviewTests() {
  let passed = 0, failed = 0
  function check(name: string, ok: boolean) { if (ok) passed++; else { failed++; console.error(name) } }
  function rejects(fn: () => unknown) { try { fn(); return false } catch { return true } }
  const now = new Date(2026, 11, 14, 12).getTime()
  const tomorrow = new Date(2026, 11, 15, 0).getTime()
  const word: VocabularyWord = { id:'w', japanese:'地理', furigana:'[ちり]', meaning:'Geography', partOfSpeech:'Noun', course:'', lesson:'', createdAt:now, updatedAt:now }
  const a = { ...createCard('w','english-recall'), dueAt:now }, b = { ...createCard('w','japanese-recall'), dueAt:now }
  const data: VocabularyData = { version:3, words:[word], cards:[a,b] }
  const original = JSON.stringify(data)
  check('New metadata', vocabularySchedulingState(a).stage === 'new')
  const legacy: VocabularyCard = { ...a }; delete legacy.scheduling
  check('Legacy new inferred', vocabularySchedulingState(legacy).stage === 'new')
  const mature = { ...legacy, interval:60*DAY_MINUTES, totalReviews:1, correctReviews:1, repetitions:1, consecutiveCorrect:1, history:[{id:'old',timestamp:now-DAY_MINUTES*MINUTE_MS,rating:'good' as const,mode:'scheduled' as const,intervalBefore:10,intervalAfter:60*DAY_MINUTES}] }
  check('Legacy mature keeps due and interval', vocabularySchedulingState(mature).stage === 'review' && vocabularySchedulingState(mature).dueAt === now && vocabularySchedulingState(mature).intervalMinutes === 60*DAY_MINUTES)
  const forgotten = { ...mature, interval:1, history:[...mature.history,{id:'lapse',timestamp:now-60000,rating:'again' as const,mode:'scheduled' as const,intervalBefore:60*DAY_MINUTES,intervalAfter:1}] }
  check('Legacy lapse recovery inferred', vocabularySchedulingState(forgotten).stage === 'relearning' && vocabularySchedulingState(forgotten).recoveryDays === 30)
  const extra = { ...legacy, history:[{...mature.history[0],mode:'extra' as const}],totalReviews:1 }
  check('Extra history does not graduate or count', vocabularySchedulingState(extra).stage === 'new' && vocabularySchedulingState(extra).reviewCount === 0)
  const preview = previewVocabularyReview(data,a.id,now)
  check('Preview initial intervals', preview.ratings.good.state.intervalMinutes===1440 && preview.ratings.easy.state.intervalMinutes===4320)
  check('Preview is read-only', JSON.stringify(data)===original)
  check('Future preview rejected', rejects(()=>previewVocabularyReview(data,a.id,now-1)))
  check('Missing preview rejected', rejects(()=>previewVocabularyReview(data,'missing',now)))
  check('Duplicate card ID rejected', rejects(()=>previewVocabularyReview({...data,cards:[a,a]},a.id,now)))
  const r = applyVocabularyReview(data,preview,'good',now+1000,'r1')
  const after = r.data.cards[0]
  check('Actual submission timestamp', after.dueAt===now+1000+1440*MINUTE_MS)
  check('Preview matches committed interval', after.interval===preview.ratings.good.state.intervalMinutes)
  check('Learning stage persisted', after.scheduling?.stage==='learning' && after.scheduling.reviewCount===1)
  check('Counters and history persisted', after.totalReviews===1 && after.correctReviews===1 && after.history[0].stageBefore==='new' && after.history[0].stageAfter==='learning')
  check('Independent recall direction', r.data.cards[1]===b)
  check('Source unchanged after submission', JSON.stringify(data)===original)
  check('Duplicate submission rejected', rejects(()=>applyVocabularyReview(r.data,preview,'good',now+1000,'r2')))
  check('Stale submission rejected even once due', rejects(()=>applyVocabularyReview(r.data,preview,'good',after.dueAt,'r2')))
  check('Invalid rating rejected', rejects(()=>applyVocabularyReview(data,preview,'bad' as 'good',now,'r2')))
  check('Submission before preview rejected', rejects(()=>applyVocabularyReview(data,preview,'good',now-1,'r2')))
  check('Duplicate record rejected', rejects(()=>applyVocabularyReview(r.data,previewVocabularyReview(r.data,b.id,now+1000),'good',now+1000,'r1')))
  const limited = {...r.data,dailyLimits:{newCards:1,reviewCards:0}}
  check('New daily allowance consumed', dailyReviewUsage(limited,now).newCards===1)
  check('New limit blocks other direction', eligibleVocabularyReviews(limited,now+1000).length===0)
  check('Limit enforced at submission after preview', rejects(()=>applyVocabularyReview({...data,dailyLimits:{newCards:0,reviewCards:null}},preview,'good',now,'r2')))
  check('Deletion does not restore allowance', dailyReviewUsage({...limited,cards:[b]},now).newCards===1)
  check('Local midnight resets usage', localReviewDay(now)!==localReviewDay(tomorrow) && dailyReviewUsage(limited,tomorrow).newCards===0)
  check('New limit permits next day', eligibleVocabularyReviews(limited,tomorrow).some(c=>c.id===b.id))
  const learning = applyVocabularyReview(limited,previewVocabularyReview(limited,a.id,after.dueAt),'good',after.dueAt,'r3')
  check('Learning exempt from both limits', learning.data.cards[0].scheduling?.stage==='review' && dailyReviewUsage(learning.data,after.dueAt).reviewCards===0)
  const reviewData = {...data,cards:[mature,b],dailyLimits:{newCards:0,reviewCards:1}}
  const lapse = applyVocabularyReview(reviewData,previewVocabularyReview(reviewData,mature.id,now),'again',now,'r4')
  check('Review lapse consumes review allowance', dailyReviewUsage(lapse.data,now).reviewCards===1 && lapse.data.cards[0].scheduling?.recoveryDays===30)
  const re = lapse.data.cards[0].dueAt
  const recovered = applyVocabularyReview(lapse.data,previewVocabularyReview(lapse.data,a.id,re),'good',re,'r5')
  check('Relearning exempt from limits', recovered.data.cards[0].interval===30*DAY_MINUTES && dailyReviewUsage(recovered.data,re).reviewCards===1)
  const undone = undoVocabularyReview(r.data,r.undo)
  check('Undo restores exact original card', JSON.stringify(undone.cards[0])===JSON.stringify(a))
  check('Undo restores daily usage', dailyReviewUsage(undone,now).newCards===0)
  check('Undo leaves other direction unchanged', undone.cards[1]===b)
  check('Repeat undo rejected', rejects(()=>undoVocabularyReview(undone,r.undo)))
  check('Undo deleted card rejected', rejects(()=>undoVocabularyReview({...r.data,cards:[b]},r.undo)))
  check('Undo changed card rejected', rejects(()=>undoVocabularyReview({...r.data,cards:[{...after,interval:2},b]},r.undo)))
  check('Invalid limits rejected', rejects(()=>validateDailyLimits({newCards:-1,reviewCards:null})) && rejects(()=>validateDailyLimits({newCards:1.5,reviewCards:null})))
  check('Corrupt scheduling rejected', rejects(()=>vocabularySchedulingState({...a,easeFactor:NaN})))
  check('Orphan card rejected', eligibleVocabularyReviews({...data,words:[]},now).length===0)
  const legacyUsage = dailyReviewUsage({...data,cards:[extra]},now)
  check('Extra reviews do not consume daily limit', legacyUsage.newCards===0 && legacyUsage.reviewCards===0)
  const roundtrip = JSON.parse(JSON.stringify(lapse.data)) as VocabularyData
  check('Serialized scheduler state survives reload', vocabularySchedulingState(roundtrip.cards[0]).recoveryDays===30 && dailyReviewUsage(roundtrip,now).reviewCards===1)
  const stale = previewVocabularyReview(reviewData,mature.id,now)
  check('Changed overdue preview rejected', rejects(()=>applyVocabularyReview(reviewData,stale,'good',now+30*DAY_MINUTES*MINUTE_MS,'r6')))
  check('Header count follows exact due timestamp', countEligibleVocabularyReviews(data, now-1) === 0 && countEligibleVocabularyReviews(data, now) === 2)
  check('Header count updates after rating', countEligibleVocabularyReviews(r.data, now+1000) === 1)
  check('Header count honors daily limits', countEligibleVocabularyReviews(limited, now+1000) === 0)
  check('Header count honors suspension', countEligibleVocabularyReviews({ ...data, cards: [{ ...a, suspended:true }, b] }, now) === 1)
  check('Header count excludes orphan cards and deduplicates IDs', countEligibleVocabularyReviews({ ...data, cards: [a,a,b,{ ...b, id:'orphan',wordId:'missing' }] }, now) === 2)
  check('Header count detects invalid limits rather than reporting zero', rejects(() => countEligibleVocabularyReviews({ ...data, dailyLimits:{ newCards:-1,reviewCards:null } },now)))
  check('Header count read-only', JSON.stringify(data) === original)
  return { passed, failed }
}
