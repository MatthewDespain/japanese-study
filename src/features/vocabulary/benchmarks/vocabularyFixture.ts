import { fixtureRandom } from '../../../shared/benchmarks/fixtureRandom'
import type { BenchmarkOptions } from '../../../shared/benchmarks/fixtureRandom'
import { COURSES } from '../../../shared/data/courses'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../shared/folders/types'
import { DEFAULT_SM2_CONFIG, getScheduler, MINUTE_MS } from '../../../shared/study/scheduling'
import type { FolderData } from '../folders/types/folder'
import { buildVocabularyFolderNodes } from '../folders/utils/vocabularyFolderMembership'
import { schedulingMetadata } from '../study/review/vocabularyReview'
import type { CardDirection, ReviewRecord, VocabularyCard, VocabularyData, VocabularyWord } from '../types/vocab'

export const FIXTURE_NOW = Date.UTC(2026, 11, 19, 12)
const DAY = 1440 * MINUTE_MS
const scheduler = getScheduler('sm2')
const config = DEFAULT_SM2_CONFIG
const examples = [
  ['地理', '[ち][り]', 'geography'], ['今日', '[きょう]', 'today'],
  ['楽しむ', '[たの]しむ', 'to enjoy'], ['木漏れ日', '[こ][も]れ[び]', 'sunlight through trees'],
  ['テレビ', '', 'television'], ['ひらがな', '', 'hiragana'],
  ['美しい', '[うつく]しい', 'beautiful'], ['余韻', '[よ][いん]', 'lingering impression'],
] as const
// Freeze the original F.7 fixture taxonomy so historical capacity and performance comparisons remain comparable.
const FIXTURE_PARTS_OF_SPEECH = ['Noun','Adjective','Verb','Adverb','Expression','Other'] as const
const kanaDigits = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん'

// Fixed-width kana suffix keeps synthetic spellings unique and furigana valid.
function suffix(index: number): string {
  let text = ''
  for (let i = 0; i < 4; i++) {
    text = kanaDigits[index % kanaDigits.length] + text
    index = Math.floor(index / kanaDigits.length)
  }
  return text
}

type FixtureOptions = BenchmarkOptions & { historyDistribution?: 'uniform' | 'exact' }

function generateVocabularyFixture({ size, seed, history, historyDistribution = 'uniform' }: FixtureOptions, visitCard?: (card: VocabularyCard) => void) {
  if (!Number.isSafeInteger(size) || size < 1 || size > 50_000) throw new RangeError('Size must be 1–50000')
  if (!Number.isSafeInteger(history) || history < 0 || history > 100) throw new RangeError('History must be 0–100')
  // Avoid accidental multi-gigabyte benchmark allocations.
  if (size * 2 * history > 2_000_000) throw new RangeError('Limit the maximum possible review records to 2 million')
  const random = fixtureRandom(seed)
  const words: VocabularyWord[] = []
  const cards: VocabularyCard[] = []
  const folderData: FolderData = { version: 3, folders: [], memberships: [] }
  const createdAt = FIXTURE_NOW - 3650 * DAY
  for (let i = 0; i < 32; i++) folderData.folders.push({ id: `benchmark-folder-${i}`, name: `Synthetic folder ${i}`, parentId: i < 8 ? CUSTOM_CONTENT_FOLDER_ID : `benchmark-folder-${i % 8}`, createdAt, updatedAt: createdAt })
  const academic = COURSES.flatMap(course => course.lessons.map(lesson => ({ course: course.id, lesson: lesson.id })))

  function makeCard(wordId: string, direction: CardDirection, index: number): VocabularyCard {
    const id = `${wordId}-${direction}`
    const sampledCount = Math.floor(random() * (history + 1))
    const count = historyDistribution === 'exact' ? history : sampledCount
    let state = scheduler.initialize(createdAt, config)
    const records: ReviewRecord[] = []
    let correct = 0, streak = 0
    for (let i = 0; i < count; i++) {
      // Regular lapses bound the generated timeline and exercise relearning.
      const rating = i % 4 === 3 ? 'again' : i % 4 === 2 && random() < 0.4 ? 'hard' : 'good'
      const result = scheduler.rate(state, rating, { now: state.dueAt, seed: id }, config)
      records.push({ id: `${id}-review-${i}`, timestamp: state.dueAt, rating, mode: 'scheduled', intervalBefore: state.intervalMinutes, intervalAfter: result.state.intervalMinutes, stageBefore: state.stage, stageAfter: result.state.stage, schedulerId: 'sm2', schedulerVersion: 1 })
      state = result.state
      correct += Number(result.correct)
      streak = result.correct ? streak + 1 : 0
    }
    // Shift the entire valid scheduling timeline. Future cards have already been reviewed.
    const offset = index !== 0 && index % 4 === 0 && count > 0 ? Math.min(state.intervalMinutes * MINUTE_MS, DAY) : index % 4 === 1 ? 0 : -DAY
    const dueAt = FIXTURE_NOW + offset
    const shift = dueAt - state.dueAt
    for (const record of records) record.timestamp += shift
    const last = records.at(-1)
    return {
      id, wordId, direction, dueAt, interval: state.intervalMinutes, easeFactor: state.easeFactor,
      scheduling: schedulingMetadata(state), repetitions: streak, totalReviews: count, correctReviews: correct,
      incorrectReviews: count - correct, consecutiveCorrect: streak, lastReviewedAt: last?.timestamp ?? null,
      lastRating: last?.rating ?? null, history: records, flagged: random() < 0.1, suspended: index !== 0 && random() < 0.05,
    }
  }
  for (let i = 0; i < size; i++) {
    const [base, reading, meaning] = examples[i % examples.length]
    const tail = suffix(i)
    const assignment = random() < 0.7 ? academic[Math.floor(random() * academic.length)] : { course: '', lesson: '' }
    const word = { id: `benchmark-word-${i}`, japanese: base + tail, furigana: reading ? reading + tail : '',
      meaning: `${meaning} ${i}${i % 7 === 0 ? `; synthetic alternative ${i}\nadditional meaning ${i}` : ''}`,
      partOfSpeech: FIXTURE_PARTS_OF_SPEECH[i % FIXTURE_PARTS_OF_SPEECH.length], ...assignment, createdAt: createdAt + i, updatedAt: createdAt + i }
    words.push(word)
    if (i % 2 === 0) folderData.memberships.push({ wordId: word.id, folderId: `benchmark-folder-${8 + i % 24}` })
    if (i % 5 === 0) folderData.memberships.push({ wordId: word.id, folderId: `benchmark-folder-${i % 8}` })
    for (const [direction, index] of [['japanese-recall', 2 * i], ['english-recall', 2 * i + 1]] as const) {
      const card = makeCard(word.id, direction, index)
      if (visitCard) visitCard(card)
      else cards.push(card)
    }
  }
  const data: VocabularyData = { version: 3, words, cards }
  return { data, folderData, nodes: buildVocabularyFolderNodes(folderData.folders), now: FIXTURE_NOW, seed }
}

export function createVocabularyFixture(options: FixtureOptions) {
  return generateVocabularyFixture(options)
}

/** Capacity audit only: retain words/folders but release each card after visiting it. */
export function visitVocabularyFixtureCards(options: FixtureOptions, visit: (card: VocabularyCard) => void) {
  const { data, folderData } = generateVocabularyFixture(options, visit)
  return { words: data.words, folderData }
}

export type VocabularyFixture = ReturnType<typeof createVocabularyFixture>
export function summarizeVocabularyFixture({ data, folderData, now }: VocabularyFixture) {
  const stages = { new: 0, learning: 0, review: 0, relearning: 0 }
  let historyRecords = 0, flagged = 0, suspended = 0, due = 0
  for (const card of data.cards) {
    stages[card.scheduling!.stage]++
    historyRecords += card.history.length
    flagged += Number(card.flagged === true)
    suspended += Number(card.suspended === true)
    due += Number(card.dueAt <= now)
  }
  return { words: data.words.length, cards: data.cards.length, folders: folderData.folders.length, memberships: folderData.memberships.length, stages, historyRecords, flagged, suspended, dueBeforeEligibility: due }
}
