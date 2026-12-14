import { getVocabularyStudyLocation } from '../../study/adapters/vocabularyStudyLocation'
import { buildVocabularyFolderDisplay, compareVocabularyFolders } from '../utils/vocabularyFolderDisplay'
import { buildVocabularyFolderNodes as buildFolderNodes } from '../utils/vocabularyFolderMembership'
import { getLessonFolderId } from '../../../../shared/folders/tree'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import type { VocabularyWord } from '../../types/vocab'

export function runVocabularyFolderDisplayTests() {
  let passed = 0, failed = 0
  function check(name: string, condition: boolean) {
    if (condition) { passed++; console.log(`PASS: ${name}`) }
    else { failed++; console.error(`FAIL: ${name}`) }
  }
  const word = (id: string, course = '', lesson = ''): VocabularyWord => ({ id, japanese: '地理', meaning: 'geography', furigana: '', partOfSpeech: '', course, lesson, createdAt: 0, updatedAt: 0 })
  const words = [word('a','Japanese II','Lesson 10'), word('b','Japanese III','Lesson 11'), word('c'), word('d'), word('e'), word('f','Japanese II','Lesson 6'), word('g','Japanese I','Lesson 99')]
  const folder = (id: string, name: string, parentId = CUSTOM_CONTENT_FOLDER_ID) => ({id,name,parentId,createdAt:0,updatedAt:0})
  const nodes = buildFolderNodes([folder('z','Review'),folder('x','Alpha'),folder('y','Review','x')])
  const memberships = [{wordId:'a',folderId:'z'},{wordId:'a',folderId:'x'},{wordId:'a',folderId:'x'},{wordId:'a',folderId:'y'},{wordId:'c',folderId:'y'},{wordId:'d',folderId:'z'},{wordId:'e',folderId:'missing'},{wordId:'e',folderId:getLessonFolderId('Japanese II','Lesson 10')}]
  const before = JSON.stringify([words,nodes,memberships])
  const result = buildVocabularyFolderDisplay(words,nodes,memberships)
  const tags = (id:string) => result.get(id)!
  const cmp = (a:string,b:string) => compareVocabularyFolders(tags(a),tags(b))
  check('Every word indexed', result.size === words.length)
  check('Academic first', tags('a')[0].kind === 'academic')
  check('Duplicate assignments deduplicated', tags('a').length === 4)
  check('Custom tags sorted by path', tags('a').slice(1).map(t=>t.id).join(',') === 'x,y,z')
  check('Full academic path', tags('a')[0].path === 'USF Modern Japanese / Japanese II / Lesson 10')
  check('Nested custom path', tags('c')[0].path === 'Custom Content / Alpha / Review')
  check('Direct memberships only', tags('c').length === 1)
  check('Same name distinct path', tags('c')[0].name === tags('d')[0].name && tags('c')[0].path !== tags('d')[0].path)
  check('Fallback for invalid memberships', tags('e')[0].kind === 'fallback')
  check('Fallback for invalid academic assignment', tags('g')[0].id === CUSTOM_CONTENT_FOLDER_ID)
  check('Course order', cmp('a','b') < 0)
  check('Lesson order', cmp('f','a') < 0)
  check('Academic before custom', cmp('b','c') < 0)
  check('Custom full path ordering', cmp('c','d') < 0)
  check('Fallback last', cmp('d','e') < 0)
  check('Reverse ordering', cmp('e','d') > 0)
  check('Equal folders compare equal', cmp('e','g') === 0)
  check('No input mutation', JSON.stringify([words,nodes,memberships]) === before)
  check('Study location prefers academic over custom', getVocabularyStudyLocation(tags('a')) === 'USF Modern Japanese / Japanese II / Lesson 10')
  check('Study location prefers deepest custom path', getVocabularyStudyLocation(tags('a').slice(1)) === 'Custom Content / Alpha / Review')
  check('Study location includes custom root', getVocabularyStudyLocation(tags('e')) === 'Custom Content')
  check('Study location handles empty tags', getVocabularyStudyLocation([]) === '')
  check('Study location does not mutate tags', tags('a').slice(1).map(t=>t.id).join(',') === 'x,y,z')
  check('Equal depth prefers alphabetically earlier path, not longer path', getVocabularyStudyLocation([{...tags('d')[0], path:'Custom Content / Zzzzzzz'}, {...tags('d')[0], path:'Custom Content / A'}]) === 'Custom Content / A')
  return {passed,failed}
}
