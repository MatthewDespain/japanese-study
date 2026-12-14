import { effectiveStudySettings, getEligibleCards } from '../engine/eligibility'
import { orderStudyCards, reconcileStudyQueue, shuffleStudyItems } from '../engine/queue'
import { createStudySession, navigateStudySession, reconcileStudySession, toggleStudyAnswer } from '../engine/session'
import { STUDY_RATINGS } from '../types/study'
import type { StudyAdapter } from '../types/study'

export function runStudyFoundationTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(label) }
  }
  const entries = [{ key: 'a' }, { key: 'b' }]
  const cards = [{ key: '1', entry: 'a', kind: 'meaning', due: 10 },
    { key: '2', entry: 'a', kind: 'reading', due: 20 },
    { key: '3', entry: 'b', kind: 'meaning', due: 5 },
    { key: '4', entry: 'missing', kind: 'meaning', due: 0 },
    { key: '5', entry: 'b', kind: 'meaning', due: NaN }]
  const adapter: StudyAdapter<typeof entries[number], typeof cards[number], string> = {
    getEntryId: e => e.key, getCardId: c => c.key, getCardEntryId: c => c.entry,
    getDirection: c => c.kind, getDueAt: c => c.due
  }
  const base = { entries, cards, selectedEntryIds: new Set(['a','b','missing']), directions: ['meaning','reading'], now: 10, adapter }
  const ids = (items: typeof cards) => items.map(c => c.key).join()
  check('Practice includes future cards and excludes orphan cards', ids(getEligibleCards({...base, mode:'practice'})) === '1,2,3,5')
  check('Review includes exact due boundary and excludes invalid dates', ids(getEligibleCards({...base, mode:'review'})) === '1,3')
  check('No selected entries means no cards', getEligibleCards({...base, selectedEntryIds:new Set<string>(), mode:'practice'}).length === 0)
  check('Direction selection', ids(getEligibleCards({...base, directions:['reading'], mode:'practice'})) === '2')
  check('Folder selection restricts entries', ids(getEligibleCards({...base, selectedEntryIds:new Set(['b']), mode:'review'})) === '3')
  check('Duplicate cards are suppressed', ids(getEligibleCards({...base, cards:[...cards, cards[0]], mode:'review'})) === '1,3')
  const settings = { format:'mcq', shuffle:false, directions:['meaning'] } as const
  const review = effectiveStudySettings('review', settings)
  check('Review forces flashcards', review.format === 'flashcards')
  check('Review forces shuffle', review.shuffle)
  check('Practice preserves format and order preference', effectiveStudySettings('practice', settings).format === 'mcq' && !settings.shuffle)
  check('Ratings retain stored identifiers', STUDY_RATINGS.join() === 'again,hard,good,easy')
  const original = ['a','b','c']
  check('Deterministic shuffle', shuffleStudyItems(original, () => 0).join() === 'b,c,a')
  check('Shuffle does not mutate source', original.join() === 'a,b,c')
  check('Sorting uses supplied comparator', orderStudyCards(cards.slice(0,3), adapter.getCardId, {shuffle:false,compare:(a,b)=>a.due-b.due}).join() === '3,1,2')
  check('Shuffled order overrides comparator', orderStudyCards(cards.slice(0,3), adapter.getCardId, {shuffle:true, random:()=>0,compare:(a,b)=>a.due-b.due}).join() === '2,3,1')
  check('Stable shuffled reconciliation', reconcileStudyQueue(['b','a','c'], ['a','b','d'], true).join() === 'b,a,d')
  check('Sorted reconciliation follows supplied order', reconcileStudyQueue(['b','a'], ['a','b','a'], false).join() === 'a,b')
  const session = createStudySession(['a','b','a','c'])
  check('Initial queue is unique', session.queue.join() === 'a,b,c' && session.currentId === 'a')
  const revealed = toggleStudyAnswer(session)
  check('Reveal does not mutate session', revealed.revealed && !session.revealed)
  const next = navigateStudySession(revealed, 1)
  check('Next hides answer', next.currentId === 'b' && !next.revealed)
  check('Previous at beginning is bounded', navigateStudySession(session,-1) === session)
  const kept = reconcileStudySession(toggleStudyAnswer(next), ['b','c','d'], true)
  check('Current card and reveal survive folder changes', kept.currentId === 'b' && kept.revealed)
  const removed = reconcileStudySession(kept,['c','d'],true)
  check('Removed current advances to surviving successor', removed.currentId === 'c' && !removed.revealed)
  const empty = reconcileStudySession(removed,[],true)
  check('Empty queue clears current', empty.currentId === null && !empty.revealed)
  check('Empty session cannot reveal', toggleStudyAnswer(empty) === empty)
  check('New eligible cards restart empty queue', reconcileStudySession(empty,['x'],true).currentId === 'x')
  check('Previous returns to prior card', navigateStudySession(next,-1).currentId === 'a')
  check('Next at end is bounded', navigateStudySession(createStudySession(['x']),1).currentId === 'x')
  return { passed, failed }
}
