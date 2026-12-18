import { matchesTypedAnswer, changeTypedAnswer, submitTypedAnswer, typedAnswerScore, shouldSubmitTypedKey, typedInputAction } from '../engine/typedAnswer'
import type { TypedHistory } from '../engine/typedAnswer'
import { normalizeVocabularyPreferences, vocabularyPracticeDirections } from '../../../features/vocabulary/study/adapters/vocabularyStudyPreferences'
import { effectiveStudySettings } from '../engine/eligibility'
export function runTypedAnswerTests() {
  let passed = 0, failed = 0
  function check(label: string, ok: boolean) { if (ok) passed++; else { failed++; console.error(label) } }
  const accepted = ['地理', 'ちり']
  check('Kanji', matchesTypedAnswer('地理', accepted))
  check('Hiragana', matchesTypedAnswer('ちり', accepted))
  check('Trim whitespace', matchesTypedAnswer('　地理 ', accepted))
  check('Unicode normalization', matchesTypedAnswer('ﾃﾚﾋﾞ', ['テレビ']))
  check('Reject romaji', !matchesTypedAnswer('chiri', accepted))
  check('Reject English', !matchesTypedAnswer('geography', accepted))
  check('Reject different kanji', !matchesTypedAnswer('塵', accepted))
  check('Reject typo', !matchesTypedAnswer('ちいり', accepted))
  check('Reject empty', !matchesTypedAnswer('　', accepted))
  check('Reject missing accepted answers', !matchesTypedAnswer('地理', []))
  const empty: TypedHistory = new Map()
  const draft = changeTypedAnswer(empty, 'a', 'ちり')
  check('Immutable draft', empty.size === 0 && draft.get('a')?.text === 'ちり')
  check('Draft is not attempted', typedAnswerScore(draft, ['a']).attempted === 0)
  check('Blank submission ignored', submitTypedAnswer(changeTypedAnswer(empty, 'a', ' '), 'a', accepted).get('a')?.result === null)
  check('Missing response ignored', submitTypedAnswer(empty, 'a', accepted) === empty)
  const correct = submitTypedAnswer(draft, 'a', accepted)
  check('Correct result', correct.get('a')?.result === 'correct')
  check('First answer locked', changeTypedAnswer(correct, 'a', 'bad') === correct)
  check('Duplicate submission ignored', submitTypedAnswer(correct, 'a', accepted) === correct)
  const mixed = submitTypedAnswer(changeTypedAnswer(correct, 'b', 'bad'), 'b', accepted)
  check('Incorrect result', mixed.get('b')?.result === 'incorrect')
  check('Previous response retained', mixed.get('a')?.text === 'ちり')
  const score = typedAnswerScore(mixed, ['a', 'b', 'c', 'a'])
  check('Unique scoped score', score.correct === 1 && score.incorrect === 1 && score.attempted === 2)
  check('Other folders excluded', typedAnswerScore(mixed, ['c']).attempted === 0)
  check('Restart empty', typedAnswerScore(new Map(), ['a','b']).attempted === 0)
  const key = { key: 'Enter', isComposing: false, keyCode: 13, repeat: false }
  check('Enter submits', shouldSubmitTypedKey(key))
  check('Composition Enter ignored', !shouldSubmitTypedKey({ ...key, isComposing: true }))
  check('Legacy IME code ignored', !shouldSubmitTypedKey({ ...key, keyCode: 229 }))
  check('Held Enter ignored', !shouldSubmitTypedKey({ ...key, repeat: true }))
  check('Space does not submit', !shouldSubmitTypedKey({ ...key, key: ' ' }))
  check('Enter checks a nonblank draft', typedInputAction(key, draft.get('a')!) === 'submit')
  check('Enter advances after submission', typedInputAction(key, correct.get('a')!) === 'next')
  check('Enter skips blank input', typedInputAction(key, { text: '', result: null }) === 'next')
  check('Right arrow keeps caret while drafting', typedInputAction({ ...key, key: 'ArrowRight' }, draft.get('a')!) === null)
  check('Right arrow advances after submission', typedInputAction({ ...key, key: 'ArrowRight' }, correct.get('a')!) === 'next')
  check('IME conversion does not advance', typedInputAction({ ...key, isComposing: true }, correct.get('a')!) === null)
  check('Legacy IME code does not advance', typedInputAction({ ...key, keyCode: 229 }, correct.get('a')!) === null)
  check('Held Enter does not advance', typedInputAction({ ...key, repeat: true }, correct.get('a')!) === null)
  check('Modified Enter does not advance', typedInputAction({ ...key, ctrlKey: true }, correct.get('a')!) === null)
  const prefs = normalizeVocabularyPreferences({ format: 'typed', directions: ['english-recall'] })
  check('Typed preference persisted', prefs.format === 'typed')
  check('Typed direction locked', vocabularyPracticeDirections(prefs).join() === 'japanese-recall')
  check('Previous direction retained', vocabularyPracticeDirections({ ...prefs, format: 'mcq' }).join() === 'english-recall')
  check('Review remains flashcards', effectiveStudySettings('review', prefs).format === 'flashcards')
  return { passed, failed }
}
