import type { VocabularyData, VocabularyWord, VocabularyCard } from '../../types/vocab'
import type { FolderData } from '../../folders/types/folder'
import type { FolderNode } from '../../../../shared/folders/types'
import { applyCustomMembershipBatch } from '../../folders/storage/bulkAssignmentStorage'
import { planBulkDeletion, applyVocabularyDeletion } from '../utils/bulkVocabularyDeletion'
import { executeBulkDeletion } from '../utils/executeBulkDeletion'

export function runBulkVocabularyDeletionTests() {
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
  const preview = (ids: string[] = ['a', 'b']) => planBulkDeletion({ selectedIds: ids, words, cards, nodes, memberships: folders.memberships })
  const plan = preview()
  console.group('Bulk vocabulary deletion tests')
  check('Two words', plan.summary.words === 2)
  check('Four cards', plan.summary.flashcards === 4)
  check('One membership', plan.summary.memberships === 1)
  check('Four review records', plan.summary.reviewRecords === 4)
  check('Duplicate selection deduplicated', preview(['a', 'a']).summary.words === 1)
  check('Missing ID rejected', rejects(() => preview(['missing'])))
  check('Blank ID rejected', rejects(() => preview([''])))
  check('Empty selection', preview([]).summary.words === 0)
  check('Snapshot detached', plan.words[0] !== words[0] && plan.cards[0].history[0] !== cards[0].history[0])
  check('Actual card count used', planBulkDeletion({ selectedIds: ['a'], words, cards: cards.slice(0, 1), nodes, memberships: [] }).summary.flashcards === 1)
  check('Invalid membership rejected', rejects(() => planBulkDeletion({ selectedIds: ['a'], words, cards, nodes, memberships: [{ wordId: 'a', folderId: 'missing' }] })))
  check('Duplicate membership rejected', rejects(() => planBulkDeletion({ selectedIds: ['a'], words, cards, nodes, memberships: [folders.memberships[0], folders.memberships[0]] })))
  function fixture(options: { ids?: string[]; folderFailure?: boolean; vocabularyFailure?: boolean; rollbackFailure?: boolean; folderThrow?: boolean; vocabularyThrow?: boolean; stale?: 'word' | 'card' | 'membership' } = {}) {
    const selectedIds = options.ids ?? ['a', 'b']
    const reviewedPlan = preview(selectedIds)
    let v = vocabulary
    let f = folders
    let folderCalls = 0
    let vocabularyCalls = 0
    const calls: string[] = []
    if (options.stale === 'word') v = { ...v, words: words.map(w => w.id === 'a' ? { ...w, meaning: 'Changed' } : w) }
    if (options.stale === 'card') v = { ...v, cards: cards.map(c => c.wordId === 'a' ? { ...c, dueAt: 999 } : c) }
    if (options.stale === 'membership') f = { ...f, memberships: [...f.memberships, { wordId: 'a', folderId: 'review' }] }
    const result = executeBulkDeletion({ selectedIds, reviewedPlan,
      getCurrentVocabularySnapshot: () => v,
      getCurrentFolderSnapshot: () => ({ nodes, memberships: f.memberships }),
      operations: {
        updateCustomMemberships: updates => {
          calls.push('folders'); folderCalls++
          if (options.folderThrow) throw new Error('Unexpected')
          if (options.folderFailure || (options.rollbackFailure && folderCalls === 2)) return false
          f = applyCustomMembershipBatch(f, updates); return true
        },
        deleteWords: reviewed => {
          calls.push('vocabulary'); vocabularyCalls++
          if (options.vocabularyThrow) throw new Error('Unexpected')
          if (options.vocabularyFailure) return false
          v = applyVocabularyDeletion(v, reviewed); return true
        }
      }
    })
    return { result, v, f, folderCalls, vocabularyCalls, calls }
  }
  const success = fixture()
  check('Successful deletion', success.result.success)
  check('Memberships first', success.calls.join() === 'folders,vocabulary')
  check('Only unselected word remains', success.v.words.length === 1 && success.v.words[0] === words[2])
  check('Only unselected cards remain intact', success.v.cards.length === 2 && success.v.cards[0] === cards[4] && success.v.cards[1] === cards[5])
  check('Unrelated memberships preserved', success.f.memberships.length === 1 && success.f.memberships[0].wordId === 'c')
  check('Folder hierarchy preserved', success.f.folders === folders.folders)
  const noFolder = fixture({ ids: ['b'] })
  check('No membership write if unnecessary', noFolder.result.success && noFolder.calls.join() === 'vocabulary')
  const empty = fixture({ ids: [] })
  check('Empty operation writes nothing', empty.result.success && empty.calls.length === 0)
  const folderFail = fixture({ folderFailure: true })
  check('Folder failure stops deletion', !folderFail.result.success && folderFail.calls.join() === 'folders' && folderFail.v === vocabulary && folderFail.f === folders)
  const vocabFail = fixture({ vocabularyFailure: true })
  check('Vocabulary failure triggers rollback', !vocabFail.result.success && vocabFail.calls.join() === 'folders,vocabulary,folders')
  check('Failed deletion preserves vocabulary', vocabFail.v === vocabulary)
  check('Rollback restores memberships', vocabFail.f.memberships.length === 2 && vocabFail.f.memberships.some(m => m.wordId === 'a' && m.folderId === 'geo') && vocabFail.f.memberships.some(m => m.wordId === 'c' && m.folderId === 'geo'))
  check('Successful rollback does not block', !vocabFail.result.success && !vocabFail.result.rollbackFailed)
  const rollbackFail = fixture({ vocabularyFailure: true, rollbackFailure: true })
  check('Rollback failure flagged', !rollbackFail.result.success && rollbackFail.result.rollbackFailed === true)
  const folderThrow = fixture({ folderThrow: true })
  check('Uncertain folder write flagged', !folderThrow.result.success && folderThrow.result.rollbackFailed === true && folderThrow.vocabularyCalls === 0)
  const vocabThrow = fixture({ vocabularyThrow: true })
  check('Uncertain deletion does not restore potentially orphaned memberships', !vocabThrow.result.success && vocabThrow.result.rollbackFailed === true && vocabThrow.folderCalls === 1)
  for (const stale of ['word', 'card', 'membership'] as const) {
    const result = fixture({ stale })
    check(`Stale ${stale} rejected before writes`, !result.result.success && result.calls.length === 0)
  }
  check('Direct storage preparation rejects stale word', rejects(() => applyVocabularyDeletion({ ...vocabulary, words: words.map(w => ({ ...w, updatedAt: 2 })) }, plan)))
  check('Input data immutable', JSON.stringify({ vocabulary, folders }) === original)
  console.log(`${passed} passed, ${failed} failed`)
  console.groupEnd()
  return { passed, failed, total: passed + failed }
}
