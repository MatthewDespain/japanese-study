import { buildVocabularyFolderNodes } from '../../folders/utils/vocabularyFolderMembership'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import { getLessonFolderId } from '../../../../shared/folders/tree'
import { createCard } from '../../flashcards/spacedRepetition'
import type { VocabularyData, VocabularyWord } from '../../types/vocab'
import { getVocabularyReviewForecast, getVocabularyReviewPool, normalizeVocabularyReviewPreferences } from '../adapters/vocabularyReviewPool'
import { createStudySession, toggleStudyAnswer } from '../../../../shared/study/engine/session'
import { reconcileReviewQueue } from '../../../../shared/study/engine/reviewQueue'

export function runVocabularyReviewFoundationTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(label) }
  }
  const now = 1000
  const lesson = getLessonFolderId('Japanese III', 'Lesson 12')
  const nodes = buildVocabularyFolderNodes([{ id: 'custom', name: 'Review', parentId: CUSTOM_CONTENT_FOLDER_ID, createdAt: 1, updatedAt: 1 }])
  const base: VocabularyWord = { id: 'a', japanese: '地理', furigana: 'ちり', meaning: 'geography', partOfSpeech: 'Noun', course: 'Japanese III', lesson: 'Lesson 12', createdAt: 1, updatedAt: 1 }
  const words = [base, { ...base, id: 'b', course: '', lesson: '' }, { ...base, id: 'c', course: '', lesson: '' }]
  const cards = words.flatMap(word => [createCard(word.id, 'english-recall'), createCard(word.id, 'japanese-recall')]).map(card => ({ ...card, dueAt: card.wordId === 'c' ? now+1 : now }))
  const data: VocabularyData = { version: 1, words, cards }
  const memberships = [{ folderId: 'custom', wordId: 'a' }, { folderId: 'custom', wordId: 'b' }]
  const all = nodes.map(node => node.id)
  const prefs = normalizeVocabularyReviewPreferences(null)
  const pool = (selectedFolderIds = all, input = data, settings = prefs, time = now) => getVocabularyReviewPool(input, { nodes, memberships, selectedFolderIds, settings, now: time })
  const ids = (result: ReturnType<typeof pool>) => result.cards.map(c => c.id)
  const a = 'a-japanese-recall', b = 'b-japanese-recall', c = 'c-japanese-recall'
  check('Review always uses both directions with shuffle', prefs.directions.join() === 'english-recall,japanese-recall' && prefs.format === 'flashcards' && prefs.shuffle)
  check('Saved MCQ and shuffle false cannot override review restrictions', normalizeVocabularyReviewPreferences({ format: 'mcq', shuffle: false }).format === 'flashcards' && normalizeVocabularyReviewPreferences({ format: 'mcq', shuffle: false }).shuffle)
  check('Legacy Review preferences cannot restrict direction or reveal furigana', normalizeVocabularyReviewPreferences({ directions: ['japanese-recall'], alwaysShowReading: true }).directions.length === 2 && !normalizeVocabularyReviewPreferences({ alwaysShowReading: true }).alwaysShowReading)
  check('Review excludes future due cards, includes exact due boundary', ids(pool()).join() === ['a-english-recall',a,'b-english-recall',b].join())
  check('Academic selection filters cards', ids(pool([lesson])).join() === ['a-english-recall',a].join())
  check('Overlapping folders do not duplicate cards', ids(pool([lesson,'custom'])).join() === ['a-english-recall',a,'b-english-recall',b].join())
  check('Cleared folders have no cards', ids(pool([])).length === 0)
  check('Future card enters on exact due timestamp', ids(pool(all,data,prefs,now+1)).includes(c))
  const mixed = normalizeVocabularyReviewPreferences({ directions: ['english-recall','japanese-recall'] })
  check('Mixed includes both independently due directions', pool(all,data,mixed).cards.length === 4)
  check('Daily new-card limit enforced', pool(all,{ ...data, dailyLimits: { newCards: 0, reviewCards: null } }).cards.length === 0)
  check('Invalid daily configuration blocks review', !!pool(all,{ ...data, dailyLimits: { newCards: -1, reviewCards: null } }).error)
  const before = JSON.stringify(data)
  pool(); pool([lesson]); pool(all,data,mixed)
  check('Read-only eligibility leaves original data unchanged', JSON.stringify(data) === before)
  const initial = reconcileReviewQueue(createStudySession([]), [a,b,c], () => 0)
  check('Initial queue is automatically shuffled', initial.queue.join() === [b,c,a].join() && initial.currentId === b)
  const revealed = toggleStudyAnswer(initial)
  const stable = reconcileReviewQueue(revealed,[a,b,c],()=>.99)
  check('Rerender preserves queue and revealed state', stable.queue.join() === initial.queue.join() && stable.revealed && stable.currentId === b)
  const appended = reconcileReviewQueue(revealed,[a,b,c,'d','e','d'],()=>0)
  check('New eligible cards append once in shuffled order', appended.queue.join() === [b,c,a,'e','d'].join() && appended.revealed)
  const removed = reconcileReviewQueue(revealed,[a,c],()=>0)
  check('Ineligible active card advances and hides answer', removed.currentId === c && !removed.revealed)
  const empty = reconcileReviewQueue(revealed,[],()=>0)
  check('Empty review queue resets active card', empty.currentId === null && !empty.revealed && empty.queue.length === 0)
  check('Reselection automatically shuffles again', reconcileReviewQueue(empty,[a,b],()=>0).currentId === b)
  const forecast = (selectedFolderIds = all, input = data, settings = prefs) => getVocabularyReviewForecast(input, { nodes, memberships, selectedFolderIds, settings, now })
  check('Forecast honors folder filter with both directions', forecast([lesson]).total === 2 && forecast(all,data,mixed).total === 6)
  check('Forecast includes selected future due cards', forecast().upcoming === 2 && forecast().nextAt === now+1)
  check('Forecast respects zero new limit', forecast(all,{...data,dailyLimits:{newCards:0,reviewCards:null}}).blocked === 4 && forecast(all,{...data,dailyLimits:{newCards:0,reviewCards:null}}).nextAt === null)
  check('Forecast remains read only', JSON.stringify(data) === before)
  return { passed, failed }
}
