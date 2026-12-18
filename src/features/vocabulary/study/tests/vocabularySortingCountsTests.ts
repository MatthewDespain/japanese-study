import { summarizeCardSort, compareOptionalNumber } from '../../../../shared/study/metadata/cardSortSummary'
import { countFolderItems } from '../../../../shared/folders/folderItemCounts'
import { CUSTOM_CONTENT_FOLDER_ID, USF_FOLDER_ID } from '../../../../shared/folders/types'
import { getLessonFolderId } from '../../../../shared/folders/tree'
import { buildVocabularyFolderNodes } from '../../folders/utils/vocabularyFolderMembership'
import { createCard } from '../../flashcards/spacedRepetition'
import type { VocabularyData, VocabularyWord } from '../../types/vocab'
import { getVocabularyReviewCounts } from '../adapters/vocabularyReviewCounts'

import { applyVocabularyReview, previewVocabularyReview, undoVocabularyReview } from '../review/vocabularyReview'

export function runVocabularySortingCountsTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) { if (condition) passed++; else { failed++; console.error('FAIL: ' + label) } }
  const now = 1000
  const base: VocabularyWord = { id: 'a', japanese: '地理', furigana: '[ち][り]', meaning: 'geography', partOfSpeech: 'Noun', course: 'Japanese III', lesson: 'Lesson 12', createdAt: 1, updatedAt: 1 }
  const words = [base, { ...base, id: 'b', course: '', lesson: '' }, { ...base, id: 'c', course: '', lesson: '' }]
  const lesson = getLessonFolderId(base.course, base.lesson)
  const nodes = buildVocabularyFolderNodes([{id:'parent',name:'Parent',parentId:CUSTOM_CONTENT_FOLDER_ID,createdAt:1,updatedAt:1},{id:'child',name:'Child',parentId:'parent',createdAt:1,updatedAt:1},{id:'empty',name:'Empty',parentId:CUSTOM_CONTENT_FOLDER_ID,createdAt:1,updatedAt:1}])
  const memberships = [{wordId:'a',folderId:'parent'},{wordId:'a',folderId:'child'},{wordId:'a',folderId:'child'},{wordId:'b',folderId:'child'}]
  const cards = words.flatMap(word => [createCard(word.id,'english-recall'),createCard(word.id,'japanese-recall')]).map(card => ({...card,dueAt:card.wordId==='c'?now+1:now}))
  const data: VocabularyData = {version:1,words,cards}
  const before = JSON.stringify(data)
  const counts = (input = data, at = now) => getVocabularyReviewCounts(input,nodes,memberships,at)
  check('Both directions counted', counts().get(lesson)===2)
  check('Academic root rollup',counts().get(USF_FOLDER_ID)===2)
  check('Custom child counts',counts().get('child')===4)
  check('Parent deduplicates child and direct memberships',counts().get('parent')===4)
  check('Root deduplicates overlapping assignments',counts().get(CUSTOM_CONTENT_FOLDER_ID)===4)
  check('Empty folder zero',counts().get('empty')===0)
  check('Exact future due boundary and unassigned fallback',counts(data,now+1).get(CUSTOM_CONTENT_FOLDER_ID)===6)
  check('Suspension excluded',counts({...data,cards:cards.map((c,i)=>i===0?{...c,suspended:true}:c)}).get(lesson)===1)
  check('Flag does not exclude',counts({...data,cards:cards.map((c,i)=>i===0?{...c,flagged:true}:c)}).get(lesson)===2)
  check('Zero new limit',counts({...data,dailyLimits:{newCards:0,reviewCards:null}}).get('parent')===0)
  check('Positive limit counts candidates not reservations',counts({...data,dailyLimits:{newCards:1,reviewCards:null}}).get('parent')===4)
  const rated = applyVocabularyReview(data, previewVocabularyReview(data, cards[0].id, now), 'again', now, 'counts-test')
  check('Successful rating removes a due card', counts(rated.data).get(lesson) === 1)
  check('Learning card returns at exact due time', counts(rated.data, now + 60_000).get(lesson) === 2)
  check('Undo restores count', counts(undoVocabularyReview(rated.data, rated.undo)).get(lesson) === 2)
  check('Counts read only',JSON.stringify(data)===before)
  const summary = summarizeCardSort([{entry:'a',due:20,interval:15},{entry:'a',due:10,interval:5},{entry:'a',due:1,interval:1,suspended:true,flagged:true},{entry:'b',due:0,interval:0,suspended:true},{entry:'c',due:0,interval:0}],c=>c.entry,c=>c.due,c=>c.interval)
  check('Earliest active due',summary.get('a')?.nextReview===10)
  check('Shortest active interval',summary.get('a')?.interval===5)
  check('Suspended flag retained',summary.get('a')?.flagged===true)
  check('All suspended missing values',summary.get('b')?.nextReview===null && summary.get('b')?.interval===null)
  check('New interval zero valid',summary.get('c')?.interval===0)
  check('Legacy unflagged',summary.get('c')?.flagged===false)
  check('Ascending numeric comparison',compareOptionalNumber(1,2,'asc')<0)
  check('Descending numeric comparison',compareOptionalNumber(1,2,'desc')>0)
  check('Missing last both orders',compareOptionalNumber(null,2,'asc')>0 && compareOptionalNumber(null,2,'desc')>0)
  check('Two missing equal',compareOptionalNumber(undefined,null,'asc')===0)
  const unique = countFolderItems(nodes,[{id:'x',folders:['parent','child']},{id:'x',folders:['child']},{id:'y',folders:['missing']}],i=>i.id,i=>i.folders)
  check('Shared counter deduplicates items and ignores missing folders',unique.get('parent')===1 && unique.get('child')===1 && unique.get(CUSTOM_CONTENT_FOLDER_ID)===1)
  return {passed,failed}
}
