import { createCard } from '../../flashcards/spacedRepetition'
import { loadVocabulary, saveVocabulary, vocabularyStorageRevision, commitVocabularyRevision } from '../../storage/vocabStorage'
import { applyVocabularyReview, previewVocabularyReview, undoVocabularyReview, vocabularySchedulingState, dailyReviewUsage, eligibleVocabularyReviews } from '../review/vocabularyReview'
import type { VocabularyData, VocabularyWord, CardRating } from '../../types/vocab'
import { getVocabularyStudyPool } from '../adapters/vocabularyStudyPool'
import { buildVocabularyFolderNodes } from '../../folders/utils/vocabularyFolderMembership'
import { buildVocabularyQuestion } from '../adapters/vocabularyMultipleChoice'
import { rememberQuestion, answerRememberedQuestion, quizHistoryScore } from '../../../../shared/study/engine/quizHistory'
import type { QuizHistory } from '../../../../shared/study/engine/quizHistory'
import { createStudySession, toggleStudyAnswer, navigateStudySession } from '../../../../shared/study/engine/session'
import { createStudyRandom } from '../../../../shared/study/engine/multipleChoice'
import { DAY_MINUTES, MINUTE_MS } from '../../../../shared/study/scheduling'
import { planBulkDeletion, applyVocabularyDeletion } from '../../library/utils/bulkVocabularyDeletion'

export function runReviewLifecycleTests() {
  let passed = 0, failed = 0
  function check(label: string, ok: boolean) { if (ok) passed++; else { failed++; console.error(label) } }
  function rejects(fn: () => unknown) { try { fn(); return false } catch { return true } }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const values = new Map<string, string>()
  let failWrite = false, failRead = false, writes = 0
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => { if (failRead) throw new Error('read blocked'); return values.get(key) ?? null },
    setItem: (key: string, value: string) => { if (failWrite) throw new Error('quota exceeded'); values.set(key, value); writes++ },
  } })
  try {
    const now = new Date(2026, 11, 14, 23, 59, 30).getTime()
    const word: VocabularyWord = { id:'a', japanese:'地理', furigana:'[ちり]', meaning:'Geography', partOfSpeech:'Noun', course:'', lesson:'', createdAt:now, updatedAt:now }
    const other = {...word,id:'b',japanese:'島',furigana:'[しま]',meaning:'Island'}
    const cards = [word,other].flatMap(w => (['english-recall','japanese-recall'] as const).map(d => ({...createCard(w.id,d),dueAt:now})))
    const initial: VocabularyData = {version:3,words:[word,other],cards,dailyLimits:{newCards:1,reviewCards:1}}
    saveVocabulary(initial)
    const initialBytes = vocabularyStorageRevision()
    const id = cards[0].id
    const preview = previewVocabularyReview(loadVocabulary(),id,now)
    const planned = applyVocabularyReview(loadVocabulary(),preview,'again',now,'first')
    check('Preview and preparation do not write', vocabularyStorageRevision()===initialBytes && writes===1)
    failWrite = true
    check('Quota failure propagates', rejects(()=>commitVocabularyRevision(planned.data,initialBytes)))
    check('Quota failure preserves exact storage bytes', vocabularyStorageRevision()===initialBytes && writes===1)
    check('Quota failure leaves daily allowance unused', dailyReviewUsage(loadVocabulary(),now).newCards===0)
    failWrite = false
    failRead = true
    check('Read failure prevents commit', rejects(()=>commitVocabularyRevision(planned.data,initialBytes)))
    failRead = false
    check('Read failure leaves bytes intact', vocabularyStorageRevision()===initialBytes)
    const revision = commitVocabularyRevision(planned.data,initialBytes)
    check('Successful retry persists once', writes===2 && revision===vocabularyStorageRevision())
    check('Stale revision cannot overwrite successful rating', rejects(()=>commitVocabularyRevision(initial,initialBytes)))
    check('Reload retains first rating and learning state', loadVocabulary().cards[0].history.length===1 && vocabularySchedulingState(loadVocabulary().cards[0]).stage==='learning')
    check('Reload retains consumed daily limit', dailyReviewUsage(loadVocabulary(),now).newCards===1)
    check('New limit blocks both directions', eligibleVocabularyReviews(loadVocabulary(),now).length===0)
    const next = loadVocabulary().cards[0].dueAt
    check('Exact due boundary excludes early card', !eligibleVocabularyReviews(loadVocabulary(),next-1).some(c=>c.id===id))
    check('Exact due boundary includes learning card', eligibleVocabularyReviews(loadVocabulary(),next).some(c=>c.id===id))
    check('Midnight resets new allowance without deleting yesterday', dailyReviewUsage(loadVocabulary(),next).newCards===0 && dailyReviewUsage(loadVocabulary(),now).newCards===1)
    const restored = undoVocabularyReview(loadVocabulary(),planned.undo)
    failWrite = true
    check('Failed undo write propagates', rejects(()=>commitVocabularyRevision(restored,revision)))
    check('Failed undo preserves committed rating', vocabularyStorageRevision()===revision && loadVocabulary().cards[0].history.length===1)
    failWrite = false
    commitVocabularyRevision(restored,revision)
    check('Successful undo restores original card after reload', JSON.stringify(loadVocabulary().cards[0])===JSON.stringify(cards[0]))
    check('Undo restores yesterday allowance', dailyReviewUsage(loadVocabulary(),now).newCards===0)
    check('Undo cannot be applied twice', rejects(()=>undoVocabularyReview(loadVocabulary(),planned.undo)))
    // Run a full lifecycle through actual serialization, never modifying Practice data.
    let at = now
    let count = 0
    function rate(rating: CardRating) {
      const data = loadVocabulary()
      const result = applyVocabularyReview(data,previewVocabularyReview(data,id,at),rating,at,`life-${++count}`)
      commitVocabularyRevision(result.data,vocabularyStorageRevision())
      const saved = loadVocabulary().cards[0]
      at = saved.dueAt
      return saved
    }
    check('First Good remains learning', rate('good').scheduling?.stage==='learning')
    check('Second Good graduates', rate('good').scheduling?.stage==='review')
    const mature = rate('easy')
    check('Mature interval grows', mature.interval>DAY_MINUTES)
    const forgotten = rate('again')
    const recovery = Math.max(1,Math.round(mature.interval/DAY_MINUTES*.5))
    check('Lapse stores half interval', forgotten.scheduling?.recoveryDays===recovery && forgotten.interval===10)
    const repeated = rate('again')
    check('Repeated lapse retains recovery and ease', repeated.scheduling?.recoveryDays===recovery && repeated.scheduling.lapses===1 && repeated.easeFactor===forgotten.easeFactor)
    check('Hard relearning schedules fifteen minutes', rate('hard').interval===15)
    const recovered = rate('good')
    check('Recovery survives multiple storage reloads', recovered.interval===recovery*DAY_MINUTES && recovered.scheduling?.stage==='review')
    check('History counters match lifecycle', recovered.history.length===7 && recovered.totalReviews===7 && recovered.correctReviews===5 && recovered.incorrectReviews===2)
    check('Other recall direction stays byte-identical', JSON.stringify(loadVocabulary().cards[1])===JSON.stringify(cards[1]))
    const beforePractice = vocabularyStorageRevision(), writesBefore = writes
    const data = loadVocabulary(), nodes = buildVocabularyFolderNodes([])
    const pool = getVocabularyStudyPool({...data,nodes,memberships:[],selectedFolderIds:nodes.map(n=>n.id),mode:'practice',settings:{format:'mcq',directions:['english-recall','japanese-recall'],shuffle:false},now:0})
    check('Practice includes future-due and limit-blocked cards', pool.cards.length===4)
    let session = createStudySession(pool.cards.map(c=>c.id))
    session = navigateStudySession(toggleStudyAnswer(session),1)
    check('Flashcard Practice navigation works', session.currentId===pool.cards[1].id)
    let history: QuizHistory = new Map()
    history = rememberQuestion(history,id,()=>buildVocabularyQuestion(word,'english-recall',data.words,new Set(data.words.map(w=>w.id)),createStudyRandom(id)))
    history = answerRememberedQuestion(history,id,other.id)
    check('Practice MCQ records wrong answer in session only', quizHistoryScore(history).attempted===1 && quizHistoryScore(history).correct===0)
    check('Practice does not write or change stored bytes', writes===writesBefore && vocabularyStorageRevision()===beforePractice)
    check('Practice does not alter card records in memory', JSON.stringify(data)===JSON.stringify(loadVocabulary()))
    const deletion = planBulkDeletion({selectedIds:[word.id],words:data.words,cards:data.cards,nodes:[],memberships:[]})
    check('Deletion snapshot detaches scheduling metadata', deletion.cards[0].scheduling!==data.cards[0].scheduling)
    const deleted = applyVocabularyDeletion(data,deletion)
    check('Deleting reviewed cards preserves usage ledger', JSON.stringify(deleted.reviewDays)===JSON.stringify(data.reviewDays))
    check('Review interval uses exact timestamps', recovered.dueAt===recovered.lastReviewedAt!+recovered.interval*MINUTE_MS)
    // Legacy migration is lazy until the first successful rating.
    const legacy = {...cards[0]}; delete legacy.scheduling
    saveVocabulary({...initial,version:2,cards:[legacy,...cards.slice(1)]})
    const legacyBytes = vocabularyStorageRevision()
    check('Legacy load and preview are lazy', vocabularySchedulingState(loadVocabulary().cards[0]).stage==='new' && previewVocabularyReview(loadVocabulary(),id,now).ratings.good.state.intervalMinutes===DAY_MINUTES && vocabularyStorageRevision()===legacyBytes)
    const migrated = applyVocabularyReview(loadVocabulary(),previewVocabularyReview(loadVocabulary(),id,now),'easy',now,'migration')
    commitVocabularyRevision(migrated.data,legacyBytes)
    check('First legacy rating materializes metadata without changing ID', loadVocabulary().cards[0].scheduling?.stage==='learning' && loadVocabulary().cards[0].id===id)
  } finally {
    if (original) Object.defineProperty(globalThis,'localStorage',original)
    else Reflect.deleteProperty(globalThis,'localStorage')
  }
  return {passed,failed}
}
