import { buildFolderNodes, getLessonFolderId } from '../../../../shared/folders/tree'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import type { VocabularyInput, VocabularyWord } from '../../types/vocab'
import { filterVocabularyWords } from '../utils/filterVocabularyWords'
import { saveVocabularyEntry } from '../utils/saveVocabularyEntry'
import type { VocabularyEntryWrites } from '../utils/saveVocabularyEntry'

export function runVocabularyLibraryTests() {
  let passed = 0
  let failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else {
      failed++
      console.error(label)
    }
  }

  const input: VocabularyInput = {
    japanese: '地理',
    furigana: '[ちり]',
    meaning: 'Geography',
    partOfSpeech: 'Noun',
    course: '',
    lesson: ''
  }
  const word: VocabularyWord = { ...input, id: 'existing', createdAt: 1, updatedAt: 2 }
  const other: VocabularyWord = {
    ...word, id: 'other', japanese: '走る', furigana: '[はし]る', meaning: 'Run', partOfSpeech: 'Verb'
  }
  const visible = new Set([word.id, other.id])
  const words = [word, other]
  check('Vocabulary search matches romaji readings', filterVocabularyWords(words, 'chiri', [], visible)[0] === word)
  check('Vocabulary search matches case-insensitive meanings', filterVocabularyWords(words, 'GEOGRAPHY', [], visible)[0] === word)
  check('Text search excludes parts of speech', filterVocabularyWords(words, 'noun', [], visible).length === 0)
  check('The part-of-speech and folder filters both constrain results',
    filterVocabularyWords(words, '', ['Noun'], visible)[0] === word &&
    filterVocabularyWords(words, '', ['Noun'], new Set([other.id])).length === 0)

  const nodes = buildFolderNodes(['before', 'after'].map(id => ({
    id, name: id, parentId: CUSTOM_CONTENT_FOLDER_ID, createdAt: 1, updatedAt: 2
  })))
  const memberships = [{ wordId: word.id, folderId: 'before' }]
  const assignment = {
    academicFolderId: getLessonFolderId('Japanese I', 'Lesson 1'),
    customFolderIds: ['after', 'obsolete', 'after']
  }
  const defaults = { nodes, memberships, input, assignment }
  const calls: string[] = []
  const operations: VocabularyEntryWrites = {
    addWord: (vocab, id) => { calls.push(`add:${id}:${vocab.course}:${vocab.lesson}`); return true },
    updateWord: (id, vocab) => { calls.push(`update:${id}:${vocab.course}:${vocab.lesson}`); return true },
    setWordFolders: (id, folderIds) => { calls.push(`assign:${id}:${folderIds.join(',')}`); return true }
  }

  const update = saveVocabularyEntry({ ...defaults, existingWord: word, operations })
  check('Editing preserves the word ID, normalizes custom assignments, then writes academic fields',
    calls.join('|') === 'assign:existing:after|update:existing:Japanese I:Lesson 1')
  check('A successful edit signals the assignment-change notice', update.error === null && update.assignmentsChanged)

  calls.length = 0
  const add = saveVocabularyEntry({ ...defaults, operations })
  const generatedId = calls[0]?.split(':')[1]
  check('Adding passes one new ID to both the membership and word writers',
    Boolean(generatedId) && calls[0] === `assign:${generatedId}:after` &&
    calls[1] === `add:${generatedId}:Japanese I:Lesson 1`)
  check('Adding assignments does not trigger the edit notice', add.error === null && !add.assignmentsChanged)

  calls.length = 0
  const unchanged = saveVocabularyEntry({
    ...defaults, existingWord: word, assignment: { academicFolderId: null, customFolderIds: ['before'] }, operations
  })
  check('Unchanged memberships avoid a folder write',
    unchanged.error === null && !unchanged.assignmentsChanged && calls.join('|') === 'update:existing::')

  calls.length = 0
  const blocked = saveVocabularyEntry({
    ...defaults, existingWord: word, operations: { ...operations, setWordFolders: () => false }
  })
  check('A failed membership write stops before the word write',
    calls.length === 0 && blocked.error?.includes('No vocabulary changes were saved.') === true)

  calls.length = 0
  const restored = saveVocabularyEntry({
    ...defaults, existingWord: word,
    operations: { ...operations, updateWord: () => { calls.push('failed edit'); return false } }
  })
  check('A failed word write restores the old membership IDs in order',
    calls.join('|') === 'assign:existing:after|failed edit|assign:existing:before' &&
    restored.error?.includes('Previous folder assignments were preserved.') === true)

  const uncertain = saveVocabularyEntry({
    ...defaults, existingWord: word,
    operations: { ...operations, updateWord: () => false, setWordFolders: (_, ids) => ids[0] === 'after' }
  })
  check('A failed restoration reports the existing recovery message',
    uncertain.error?.includes('could not be restored') === true && !uncertain.assignmentsChanged)
  return { passed, failed }
}
