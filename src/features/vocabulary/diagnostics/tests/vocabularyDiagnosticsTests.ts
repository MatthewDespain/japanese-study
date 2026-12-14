import { inspectVocabularyIntegrity } from '../vocabularyDiagnostics'

export function runVocabularyDiagnosticsTests() {
  let passed = 0
  let failed = 0
  function check(label: string, condition: boolean) {
    if (condition) { passed++; console.log(`PASS: ${label}`) }
    else { failed++; console.error(`FAIL: ${label}`) }
  }
  const vocab = { version: 3, words: [{ id: 'w', course: 'Japanese III', lesson: 'Lesson 11' }], cards: [{ id: 'a', wordId: 'w', direction: 'english-recall' }, { id: 'b', wordId: 'w', direction: 'japanese-recall' }] }
  const folders = { version: 3, folders: [{ id: 'f', parentId: 'root:custom' }], memberships: [{ wordId: 'w', folderId: 'f' }] }
  const snapshot = JSON.stringify([vocab, folders])
  const has = (name: string, v: unknown = vocab, f: unknown = folders) => inspectVocabularyIntegrity(v, f).checks.some(c => c.name === name && c.issues.length > 0)
  check('Healthy library passes 14 checks', inspectVocabularyIntegrity(vocab, folders).passed === 14)
  check('Empty library passes', inspectVocabularyIntegrity({ version: 3, words: [], cards: [] }, { version: 3, folders: [], memberships: [] }).failed === 0)
  check('Duplicate word', has('Unique vocabulary IDs', { ...vocab, words: [...vocab.words, ...vocab.words] }))
  check('Duplicate card', has('Unique flashcard IDs', { ...vocab, cards: [...vocab.cards, vocab.cards[0]] }))
  check('Duplicate folder', has('Unique folder IDs', vocab, { ...folders, folders: [...folders.folders, ...folders.folders] }))
  check('Reserved folder ID', has('Unique folder IDs', vocab, { ...folders, folders: [{ id: 'root:custom', parentId: 'root:usf' }] }))
  check('Duplicate membership', has('Unique memberships', vocab, { ...folders, memberships: [...folders.memberships, ...folders.memberships] }))
  check('Orphaned card', has('No orphaned flashcards', { ...vocab, cards: [{ ...vocab.cards[0], wordId: 'missing' }] }))
  check('Orphaned membership', has('No orphaned memberships', vocab, { ...folders, memberships: [{ wordId: 'missing', folderId: 'f' }] }))
  check('Invalid folder membership', has('Valid folder memberships', vocab, { ...folders, memberships: [{ wordId: 'w', folderId: 'missing' }] }))
  check('Root membership invalid', has('Valid folder memberships', vocab, { ...folders, memberships: [{ wordId: 'w', folderId: 'root:custom' }] }))
  check('Invalid academic pair', has('Valid academic assignments', { ...vocab, words: [{ id: 'w', course: 'Japanese I', lesson: 'Lesson 11' }] }))
  check('Partial academic pair', has('Valid academic assignments', { ...vocab, words: [{ id: 'w', course: 'Japanese III', lesson: '' }] }))
  check('Unassigned word valid', !has('Valid academic assignments', { ...vocab, words: [{ id: 'w', course: '', lesson: '' }] }))
  check('Invalid folder parent', has('Valid folder parent references', vocab, { ...folders, folders: [{ id: 'f', parentId: 'missing' }] }))
  check('Legacy parent detected in raw data', has('Valid folder parent references', vocab, { ...folders, folders: [{ id: 'f', parentId: 'main' }] }))
  check('Self cycle', has('No circular folder hierarchies', vocab, { ...folders, folders: [{ id: 'f', parentId: 'f' }] }))
  check('Two-folder cycle', has('No circular folder hierarchies', vocab, { ...folders, folders: [{ id: 'f', parentId: 'g' }, { id: 'g', parentId: 'f' }] }))
  check('Valid nested folders', !has('No circular folder hierarchies', vocab, { ...folders, folders: [...folders.folders, { id: 'g', parentId: 'f' }] }))
  check('Missing card', has('No missing flashcards', { ...vocab, cards: [vocab.cards[0]] }))
  check('Excess card', has('No excess flashcards', { ...vocab, cards: [...vocab.cards, { ...vocab.cards[0], id: 'c' }] }))
  check('Duplicate direction', has('Correct flashcard directions', { ...vocab, cards: [vocab.cards[0], { ...vocab.cards[0], id: 'b' }] }))
  check('Invalid direction', has('Correct flashcard directions', { ...vocab, cards: [{ ...vocab.cards[0], direction: 'other' }, vocab.cards[1]] }))
  check('Malformed dataset', has('Valid storage structure and supported versions', null))
  check('Malformed record', has('Valid storage structure and supported versions', { ...vocab, words: [null] }))
  check('Unknown version', has('Valid storage structure and supported versions', { ...vocab, version: 999 }))
  check('Invalid ID', has('Unique vocabulary IDs', { ...vocab, words: [{ id: '' }] }))
  check('Input data unchanged', JSON.stringify([vocab, folders]) === snapshot)
  console.log(`${passed} passed, ${failed} failed`)
  return { passed, failed, total: passed + failed }
}
