import type { VocabularyData, VocabularyWord, VocabularyCard } from '../../types/vocab'
import type { FolderData } from '../types/folder'
import type { FolderNode } from '../../../../shared/folders/types'
import type { BulkAssignmentRequest } from '../types/bulkFolderAssignment'
import { applyAcademicAssignmentBatch, applyCustomMembershipBatch } from '../storage/bulkAssignmentStorage'
import { planBulkAssignment } from '../utils/bulkFolderAssignment'
import { executeBulkAssignment } from '../utils/executeBulkAssignment'

export function runBulkAssignmentStorageTests() {
  let passed = 0
  let failed = 0
  function check(label: string, condition: boolean) {
    if (condition) { passed++; console.log(`PASS: ${label}`) }
    else { failed++; console.error(`FAIL: ${label}`) }
  }
  function rejects(fn: () => unknown) {
    try { fn(); return false } catch { return true }
  }
  const nodes: FolderNode[] = [
    { id: 'root:custom', name: 'Custom Content', type: 'root', parentId: null },
    { id: 'l11', name: 'Lesson 11', type: 'lesson', parentId: 'course:Japanese III', courseId: 'Japanese III', lessonId: 'Lesson 11' },
    { id: 'l12', name: 'Lesson 12', type: 'lesson', parentId: 'course:Japanese III', courseId: 'Japanese III', lessonId: 'Lesson 12' },
    { id: 'geo', name: 'Geography', type: 'custom', parentId: 'root:custom' },
    { id: 'review', name: 'Exam Review', type: 'custom', parentId: 'root:custom' }
  ]
  const words: VocabularyWord[] = [
    { id: 'a', japanese: '地理', furigana: '[ちり]', meaning: 'Geography', partOfSpeech: 'Noun', course: 'Japanese III', lesson: 'Lesson 11', createdAt: 1, updatedAt: 1 },
    { id: 'b', japanese: '島', furigana: '[しま]', meaning: 'Island', partOfSpeech: 'Noun', course: '', lesson: '', createdAt: 1, updatedAt: 1 },
    { id: 'c', japanese: '文化', furigana: '[ぶんか]', meaning: 'Culture', partOfSpeech: 'Noun', course: '', lesson: '', createdAt: 1, updatedAt: 1 }
  ]
  const cards: VocabularyCard[] = words.flatMap(word => (['english-recall', 'japanese-recall'] as const).map(direction => ({
    id: `${word.id}-${direction}`, wordId: word.id, direction,
    dueAt: 500, interval: 1440, repetitions: 1, easeFactor: 2.5,
    totalReviews: 1, correctReviews: 1, incorrectReviews: 0, consecutiveCorrect: 1,
    lastReviewedAt: 100, lastRating: 'good',
    history: [{ id: `review-${word.id}-${direction}`, timestamp: 100, rating: 'good', mode: 'scheduled', intervalBefore: 0, intervalAfter: 1440 }]
  })))
  const vocabulary: VocabularyData = { version: 3, words, cards }
  const folders: FolderData = {
    version: 3,
    folders: ['geo', 'review'].map(id => ({ id, name: id, parentId: 'root:custom', createdAt: 1, updatedAt: 1 })),
    memberships: [{ wordId: 'a', folderId: 'geo' }, { wordId: 'c', folderId: 'geo' }]
  }
  const original = JSON.stringify({ vocabulary, folders })
  const request: BulkAssignmentRequest = { mode: 'add', conflictPolicy: 'replace', destinations: { academicFolderId: 'l12', customFolderIds: ['review'] } }
  const selectedIds = ['a', 'b']
  function fixture(options: { folderFailure?: boolean; vocabularyFailure?: boolean; rollbackFailure?: boolean; vocabularyThrow?: boolean; folderThrow?: boolean; stale?: boolean; request?: BulkAssignmentRequest } = {}) {
    let v = vocabulary
    let f = folders
    let vocabularyCalls = 0
    let folderCalls = 0
    const calls: string[] = []
    const actualRequest = options.request ?? request
    const reviewedPlan = planBulkAssignment({ selectedIds, words: v.words, nodes, memberships: f.memberships, request: actualRequest })
    if (options.stale) v = { ...v, words: v.words.map(word => word.id === 'a' ? { ...word, lesson: 'Lesson 12' } : word) }
    const result = executeBulkAssignment({
      selectedIds, request: actualRequest, reviewedPlan,
      getCurrentWords: () => v.words,
      getCurrentFolderSnapshot: () => ({ nodes, memberships: f.memberships }),
      operations: {
        updateAcademicAssignments: updates => {
          calls.push('vocabulary'); vocabularyCalls++
          if (options.vocabularyThrow) throw new Error('Unexpected exception')
          if (options.vocabularyFailure) return false
          v = applyAcademicAssignmentBatch(v, updates, 999)
          return true
        },
        updateCustomMemberships: updates => {
          calls.push('folders'); folderCalls++
          if (options.folderThrow) throw new Error('Unexpected exception')
          if (options.folderFailure || (options.rollbackFailure && folderCalls === 2)) return false
          f = applyCustomMembershipBatch(f, updates)
          return true
        }
      }
    })
    return { result, v, f, vocabularyCalls, folderCalls, calls }
  }
  console.group('Bulk assignment storage tests')
  const success = fixture()
  check('Successful batch', success.result.success)
  check('One vocabulary write', success.vocabularyCalls === 1)
  check('One folder write', success.folderCalls === 1)
  check('Folders saved first', success.calls.join() === 'folders,vocabulary')
  check('Both academic assignments updated', success.v.words.slice(0, 2).every(word => word.lesson === 'Lesson 12'))
  check('Changed words receive timestamp', success.v.words.slice(0, 2).every(word => word.updatedAt === 999))
  check('Vocabulary text and creation time preserved', success.v.words.slice(0, 2).every((word, i) => word.japanese === words[i].japanese && word.meaning === words[i].meaning && word.furigana === words[i].furigana && word.partOfSpeech === words[i].partOfSpeech && word.createdAt === words[i].createdAt && word.id === words[i].id))
  check('Unselected word unchanged', success.v.words[2] === words[2])
  check('Cards and full review history preserved', success.v.cards === cards && JSON.stringify(success.v.cards) === JSON.stringify(cards))
  check('Existing unrelated membership preserved', success.f.memberships.some(m => m.wordId === 'c' && m.folderId === 'geo'))
  check('Existing selected membership preserved in add mode', success.f.memberships.some(m => m.wordId === 'a' && m.folderId === 'geo'))
  check('Both new custom memberships added', success.f.memberships.filter(m => m.folderId === 'review').length === 2)
  check('Folder hierarchy unchanged', success.f.folders === folders.folders)
  const academic = fixture({ request: { ...request, destinations: { academicFolderId: 'l12', customFolderIds: [] } } })
  check('Academic-only success', academic.result.success)
  check('Academic-only skips folder write', academic.folderCalls === 0 && academic.vocabularyCalls === 1)
  const custom = fixture({ request: { ...request, destinations: { academicFolderId: null, customFolderIds: ['review'] } } })
  check('Custom-only success', custom.result.success)
  check('Custom-only retains academic assignments', custom.v.words.every((word, i) => word.course === words[i].course && word.lesson === words[i].lesson))
  check('Custom-only updates timestamp', custom.v.words[0].updatedAt === 999 && custom.vocabularyCalls === 1 && custom.folderCalls === 1)
  const noop = fixture({ request: { ...request, destinations: { academicFolderId: null, customFolderIds: [] } } })
  check('No-op succeeds without writes', noop.result.success && noop.folderCalls === 0 && noop.vocabularyCalls === 0)
  const folderFail = fixture({ folderFailure: true })
  check('Folder failure reported', !folderFail.result.success)
  check('Folder failure prevents vocabulary save', folderFail.vocabularyCalls === 0 && folderFail.v === vocabulary && folderFail.f === folders)
  const vocabFail = fixture({ vocabularyFailure: true })
  check('Vocabulary failure reported', !vocabFail.result.success)
  check('Vocabulary failure rolls back folders', vocabFail.calls.join() === 'folders,vocabulary,folders')
  check('Rollback restores memberships', vocabFail.f.memberships.length === folders.memberships.length && folders.memberships.every(m => vocabFail.f.memberships.some(n => n.wordId === m.wordId && n.folderId === m.folderId)))
  check('Vocabulary unchanged after failure', vocabFail.v === vocabulary)
  const rollbackFail = fixture({ vocabularyFailure: true, rollbackFailure: true })
  check('Rollback failure explicitly flagged', !rollbackFail.result.success && rollbackFail.result.rollbackFailed === true)
  const unexpected = fixture({ vocabularyThrow: true })
  check('Uncertain vocabulary exception blocks retry', !unexpected.result.success && unexpected.result.rollbackFailed === true && unexpected.folderCalls === 1)
  const unexpectedFolder = fixture({ folderThrow: true })
  check('Uncertain folder exception blocks retry', !unexpectedFolder.result.success && unexpectedFolder.result.rollbackFailed === true && unexpectedFolder.vocabularyCalls === 0)
  const stale = fixture({ stale: true })
  check('Stale preview rejected before writes', !stale.result.success && stale.folderCalls === 0 && stale.vocabularyCalls === 0)
  const update = { wordId: 'a', beforeCourse: 'Japanese III', beforeLesson: 'Lesson 11', course: 'Japanese III', lesson: 'Lesson 12' }
  check('Missing academic word rejected', rejects(() => applyAcademicAssignmentBatch(vocabulary, [{ ...update, wordId: 'missing' }])))
  check('Stale academic assignment rejected', rejects(() => applyAcademicAssignmentBatch(vocabulary, [{ ...update, beforeLesson: 'Lesson 12' }])))
  check('Invalid academic destination rejected', rejects(() => applyAcademicAssignmentBatch(vocabulary, [{ ...update, lesson: 'Lesson 99' }])))
  check('Duplicate academic update rejected', rejects(() => applyAcademicAssignmentBatch(vocabulary, [update, update])))
  const membership = { wordId: 'a', beforeFolderIds: ['geo'], folderIds: ['review', 'review'] }
  check('Duplicate target memberships deduplicated', applyCustomMembershipBatch(folders, [membership]).memberships.filter(m => m.wordId === 'a').length === 1)
  check('Stale membership rejected', rejects(() => applyCustomMembershipBatch(folders, [{ ...membership, beforeFolderIds: [] }])))
  check('Deleted destination rejected', rejects(() => applyCustomMembershipBatch(folders, [{ ...membership, folderIds: ['missing'] }])))
  check('Duplicate membership update rejected', rejects(() => applyCustomMembershipBatch(folders, [membership, membership])))
  check('No-op membership preparation returns original data', applyCustomMembershipBatch(folders, [{ ...membership, folderIds: ['geo'] }]) === folders)
  check('Empty academic batch returns original data', applyAcademicAssignmentBatch(vocabulary, []) === vocabulary)
  check('Input data never mutated', JSON.stringify({ vocabulary, folders }) === original)
  console.log(`${passed} passed, ${failed} failed`)
  console.groupEnd()
  return { passed, failed, total: passed + failed }
}
