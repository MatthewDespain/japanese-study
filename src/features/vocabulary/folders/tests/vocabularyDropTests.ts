import { vocabularyDropRequest } from '../utils/vocabularyDrop'
import { CUSTOM_CONTENT_FOLDER_ID, USF_FOLDER_ID } from '../../../../shared/folders/types'
import type { FolderNode } from '../../../../shared/folders/types'

export function runVocabularyDropTests() {
  let passed = 0
  let failed = 0
  function check(name: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(`FAIL: ${name}`) }
  }
  const custom: FolderNode = { id: 'c', name: 'Custom', type: 'custom', parentId: CUSTOM_CONTENT_FOLDER_ID }
  const lesson: FolderNode = { id: 'l', name: 'Lesson 12', type: 'lesson', parentId: 'course', courseId: 'Japanese III', lessonId: 'Lesson 12' }
  const root: FolderNode = { id: CUSTOM_CONTENT_FOLDER_ID, name: 'Custom Content', type: 'root', parentId: null }
  const add = vocabularyDropRequest(custom)
  check('custom add mode', add?.mode === 'add')
  check('custom destination', add?.destinations.customFolderIds.join() === 'c' && add.destinations.academicFolderId === null)
  const academic = vocabularyDropRequest(lesson)
  check('lesson add mode', academic?.mode === 'add')
  check('lesson conflict replaces', academic?.conflictPolicy === 'replace')
  check('lesson destination', academic?.destinations.academicFolderId === 'l' && academic.destinations.customFolderIds.length === 0)
  const clear = vocabularyDropRequest(root)
  check('root clears', clear?.mode === 'replace' && clear.destinations.academicFolderId === null && clear.destinations.customFolderIds.length === 0)
  check('USF rejected', vocabularyDropRequest({ ...root, id: USF_FOLDER_ID }) === null)
  check('course rejected', vocabularyDropRequest({ ...root, type: 'course' }) === null)
  check('malformed lesson rejected', vocabularyDropRequest({ ...lesson, lessonId: undefined }) === null)
  check('missing target rejected', vocabularyDropRequest(undefined) === null)
  return { passed, failed }
}
