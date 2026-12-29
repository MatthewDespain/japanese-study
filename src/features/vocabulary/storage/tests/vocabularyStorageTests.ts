import { loadVocabulary, saveVocabulary, loadVocabularySnapshot, commitVocabularyRevision } from '../vocabStorage'
import type { VocabularyCard, VocabularyWord } from '../../types/vocab'

const storedWord: VocabularyWord = {
  id: 'existing-word', japanese: '地理', furigana: '[ちり]', meaning: 'Geography',
  partOfSpeech: 'Noun', course: 'Japanese II', lesson: 'Lesson 6',
  createdAt: 1700000000000, updatedAt: 1700086400000,
}

const reviewedCard: VocabularyCard = {
  id: 'existing-english-card', wordId: storedWord.id, direction: 'english-recall',
  dueAt: 1700345600000, interval: 3, repetitions: 1, easeFactor: 2.5,
  totalReviews: 1, correctReviews: 1, incorrectReviews: 0, consecutiveCorrect: 1,
  lastReviewedAt: 1700086400000, lastRating: 'good',
  history: [{ id: 'existing-review', timestamp: 1700086400000, rating: 'good',
    mode: 'scheduled', intervalBefore: 1, intervalAfter: 3 }],
}

const storedCards: VocabularyCard[] = [reviewedCard, {
  ...reviewedCard, id: 'existing-japanese-card', direction: 'japanese-recall',
  dueAt: storedWord.createdAt, interval: 0, repetitions: 0,
  totalReviews: 0, correctReviews: 0, consecutiveCorrect: 0,
  lastReviewedAt: null, lastRating: null, history: [],
}]

export function runVocabularyStorageTests() {
  let passed = 0
  let failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else {
      failed++
      console.error(label)
    }
  }

  const key = 'japanese-study-vocab-v1'
  const folderKey = 'japanese-study-folders-v1'
  const folderState = '{"version":3,"folders":[],"memberships":[]}'
  const values = new Map([[folderKey, folderState]])
  const storage = {
    getItem: (name: string) => values.get(name) ?? null,
    setItem: (name: string, value: string) => { values.set(name, value) },
  }
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })

  try {
    for (const version of [1, 2, 3]) {
      const raw = JSON.stringify({
        version,
        words: [{ ...storedWord, furigana: version === 1 ? 'ちり' : storedWord.furigana }],
        cards: storedCards,
      })
      values.set(key, raw)
      const loaded = loadVocabulary()
      check(`Version ${version} loads the existing word and normalizes the legacy reading`,
        loaded.version === 3 && JSON.stringify(loaded.words) === JSON.stringify([storedWord]))
      check(`Version ${version} retains card IDs, directions, schedule, and review history`,
        JSON.stringify(loaded.cards) === JSON.stringify(storedCards))
      check(`Version ${version} load leaves the original bytes untouched`, values.get(key) === raw)
    }
    const raw = values.get(key)!
    const snapshot = loadVocabularySnapshot()
    check('Vocabulary snapshot binds normalized data to exact legacy bytes', snapshot.revision === raw && snapshot.data.version === 3 && values.get(key) === raw)
    const changed = { ...snapshot.data, words: [{ ...snapshot.data.words[0], meaning: 'Changed elsewhere' }] }
    saveVocabulary(changed)
    let staleRejected = false
    try { commitVocabularyRevision(snapshot.data, snapshot.revision) } catch { staleRejected = true }
    check('Vocabulary compatibility API rejects a stale snapshot', staleRejected && values.get(key) === JSON.stringify(changed))
    values.set(key, raw)
    const loaded = loadVocabulary()
    const edited = { ...loaded, words: [{ ...loaded.words[0], meaning: 'Physical geography' }] }
    saveVocabulary(edited)
    check('Editing a word stores the same IDs and review history under the original key',
      values.get(key) === JSON.stringify(edited) && JSON.stringify(loadVocabulary()) === JSON.stringify(edited))
    check('Editing vocabulary does not change folder storage or create another key',
      values.size === 2 && values.get(folderKey) === folderState)
    const withNotes={...edited,words:[{...edited.words[0],notes:'**Usage**\n- 地[ち]理[り]'}]}
    saveVocabulary(withNotes)
    check('Formatted notes survive legacy storage reload',loadVocabulary().words[0].notes===withNotes.words[0].notes&&JSON.stringify(loadVocabulary().cards)===JSON.stringify(edited.cards))
    saveVocabulary({...withNotes,words:[{...withNotes.words[0],notes:''}]})
    check('Notes can be cleared without touching flashcards',loadVocabulary().words[0].notes===''&&JSON.stringify(loadVocabulary().cards)===JSON.stringify(edited.cards))
    const scheduled = { ...edited, dailyLimits: { newCards: 20, reviewCards: 100 }, reviewDays: { '2026-12-14': { newCards: 2, reviewCards: 3 } } }
    saveVocabulary(scheduled)
    check('Daily limits and usage survive actual storage reload', JSON.stringify(loadVocabulary()) === JSON.stringify(scheduled))
    const updated = { ...scheduled, cards: scheduled.cards.map(card => ({ ...card, scheduling: { schedulerId: 'sm2' as const, schedulerVersion: 1 as const, stage: 'learning' as const, learningStep: 1 as const, recoveryDays: null, reviewCount: 1, lapses: 0, isLeech: false } })) }
    saveVocabulary(updated)
    check('Scheduler metadata survives actual storage reload', JSON.stringify(loadVocabulary()) === JSON.stringify(updated))
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }

  return { passed, failed }
}
