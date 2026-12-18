import { buildVocabularyFolderNodes } from '../../folders/utils/vocabularyFolderMembership'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import { getLessonFolderId } from '../../../../shared/folders/tree'
import { createCard } from '../../flashcards/spacedRepetition'
import type { VocabularyWord } from '../../types/vocab'
import { getVocabularyStudyPool } from '../adapters/vocabularyStudyPool'
import { createStudySession, navigateStudySession, reconcileStudySession, toggleStudyAnswer } from '../../../../shared/study/engine/session'

export function runVocabularyPracticeTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(label) }
  }
  const lesson = getLessonFolderId('Japanese III', 'Lesson 12')
  const nodes = buildVocabularyFolderNodes([{ id: 'custom', name: 'Practice', parentId: CUSTOM_CONTENT_FOLDER_ID, createdAt: 1, updatedAt: 1 }])
  const base: VocabularyWord = { id: 'a', japanese: '地理', furigana: 'ちり', meaning: 'geography', partOfSpeech: 'Noun', course: 'Japanese III', lesson: 'Lesson 12', createdAt: 1, updatedAt: 1 }
  const words = [base, { ...base, id: 'b', course: '', lesson: '' }, { ...base, id: 'c', course: '', lesson: '' }]
  const cards = words.flatMap(word => [createCard(word.id, 'english-recall'), createCard(word.id, 'japanese-recall')]).map(card => ({ ...card, dueAt: 1000 }))
  const memberships = [{ folderId: 'custom', wordId: 'a' }, { folderId: 'custom', wordId: 'b' }]
  const pool = (selectedFolderIds: string[]) => getVocabularyStudyPool({ words, cards, nodes, memberships, selectedFolderIds, mode: 'practice', settings: { format: 'flashcards', directions: ['english-recall'], shuffle: false }, now: 0 }).cards.map(card => card.id)
  const a = 'a-english-recall', b = 'b-english-recall', c = 'c-english-recall'
  check('Fixture lesson exists', nodes.some(node => node.id === lesson))
  check('All folders include all words and future-due cards', pool(nodes.map(node => node.id)).join() === [a,b,c].join())
  check('Academic selection includes academic word', pool([lesson]).join() === a)
  check('Custom selection includes custom assignments', pool(['custom']).join() === [a,b].join())
  check('Overlapping academic and custom assignment is unique', pool([lesson,'custom']).join() === [a,b].join())
  check('Unassigned word uses default Custom Content', pool([CUSTOM_CONTENT_FOLDER_ID]).join() === c)
  check('No selected folders means no eligible cards', pool([]).length === 0)
  const start = createStudySession(pool(nodes.map(node => node.id)))
  const current = toggleStudyAnswer(navigateStudySession(start, 1))
  const retained = reconcileStudySession(current, pool(['custom']), false)
  check('Retained current card keeps its revealed answer', retained.currentId === b && retained.revealed)
  const removed = reconcileStudySession(current, pool([CUSTOM_CONTENT_FOLDER_ID]), false)
  check('Removed current advances and hides answer', removed.currentId === c && !removed.revealed)
  const empty = reconcileStudySession(current, pool([]), false)
  check('Clearing selection clears card', empty.currentId === null && empty.queue.length === 0 && !empty.revealed)
  check('Reselecting a folder starts a hidden card', reconcileStudySession(empty, pool([lesson]), false).currentId === a && !reconcileStudySession(empty, pool([lesson]), false).revealed)
  const typed = getVocabularyStudyPool({ words, cards, nodes, memberships, selectedFolderIds: [lesson,'custom'], mode: 'practice', settings: { format: 'typed', directions: ['english-recall','japanese-recall'], shuffle: false }, now: 0 })
  check('Typed pool locks Japanese recall and deduplicates overlapping folders', typed.cards.map(card => card.id).join() === 'a-japanese-recall,b-japanese-recall')
  check('Typed pool ignores future schedules', typed.cards.every(card => card.dueAt > 0))
  return { passed, failed }
}
