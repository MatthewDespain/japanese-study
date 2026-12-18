import { formatProgressInterval, formatStudyDateAdded, getVocabularyProgressCards } from '../utils/vocabularyStudyProgress'
import type { VocabularyCard } from '../../types/vocab'

export function runVocabularyStudyProgressTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) { if (condition) passed++; else { failed++; console.error(label) } }
  const base: VocabularyCard = { id: 'a', wordId: 'w', direction: 'english-recall', dueAt: 0, interval: 1440, repetitions: 0, easeFactor: 2.5, totalReviews: 0, correctReviews: 0, incorrectReviews: 0, consecutiveCorrect: 0, lastReviewedAt: null, lastRating: null, history: [] }
  const cards: VocabularyCard[] = [base, { ...base, id: 'b', direction: 'japanese-recall', interval: 10, flagged: true, suspended: true }, { ...base, id: 'c', wordId: 'other' }]
  const original = JSON.stringify(cards)
  const progress = getVocabularyProgressCards('w', cards)
  check('New interval', formatProgressInterval(0) === 'Not yet scheduled')
  check('Singular minute', formatProgressInterval(1) === '1 minute')
  check('Minutes', formatProgressInterval(10) === '10 minutes')
  check('Hours', formatProgressInterval(90) === '1.5 hours')
  check('Days', formatProgressInterval(4320) === '3 days')
  check('Invalid interval', formatProgressInterval(-1) === 'Unavailable')
  check('Only matching entry', progress.length === 2 && progress.every(card => card.id !== 'c'))
  check('Japanese recall first', progress[0].label === 'Japanese recall' && progress[1].label === 'English recall')
  check('Independent intervals', progress[0].interval === '10 minutes' && progress[1].interval === '1 day')
  check('Independent flags and suspension', progress[0].flagged && progress[0].suspended && !progress[1].flagged && !progress[1].suspended)
  check('No scheduling internals in view model', !('easeFactor' in progress[0]) && !('history' in progress[0]))
  check('Original records unchanged', JSON.stringify(cards) === original)
  check('Missing entry', getVocabularyProgressCards('missing', cards).length === 0)
  const date = new Date(2026, 11, 16).getTime()
  check('Date added', formatStudyDateAdded(date) === new Date(date).toLocaleDateString(undefined, { year: '2-digit', month: 'numeric', day: 'numeric' }))
  check('Invalid date', formatStudyDateAdded(NaN) === 'Unknown')
  return { passed, failed }
}
