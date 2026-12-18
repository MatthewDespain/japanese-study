import { incorrectStudyIds, retryStudyPool, startStudyRetry, restartStudyRound } from '../engine/retry'
import { incorrectQuizIds, quizHistoryScore, rememberQuestion, answerRememberedQuestion } from '../engine/quizHistory'
import type { QuizHistory } from '../engine/quizHistory'
import { changeTypedAnswer, submitTypedAnswer, incorrectTypedIds, typedAnswerScore } from '../engine/typedAnswer'
import type { TypedHistory } from '../engine/typedAnswer'
import { createStudySession } from '../engine/session'
import { resumeStudyCompletion } from '../engine/completion'

export function runRetryTests() {
  let passed = 0, failed = 0
  function check(label: string, ok: boolean) { if (ok) passed++; else { failed++; console.error(label) } }
  const full = ['a-jp', 'a-en', 'b-jp', 'c-jp', 'd-jp']
  const q = { correctId: 'yes', choices: [{ id: 'yes', label: 'Yes', keys: ['yes'] }, { id: 'no', label: 'No', keys: ['no'] }] }
  const keyFor = (id: string) => `${id}:mcq`
  let quiz: QuizHistory = new Map()
  for (const id of full) quiz = rememberQuestion(quiz, keyFor(id), () => id === 'd-jp' ? null : q)
  quiz = answerRememberedQuestion(quiz, keyFor('a-jp'), 'no')
  quiz = answerRememberedQuestion(quiz, keyFor('a-en'), 'yes')
  quiz = answerRememberedQuestion(quiz, keyFor('b-jp'), 'no')
  quiz = answerRememberedQuestion(rememberQuestion(quiz, keyFor('outside'), () => q), keyFor('outside'), 'no')
  const missed = incorrectQuizIds(quiz, full, keyFor)
  check('MCQ retries wrong directions only', missed.join() === 'a-jp,b-jp')
  check('MCQ skips unanswered and fallback', !missed.includes('c-jp') && !missed.includes('d-jp'))
  check('MCQ deduplicates and follows queue order', incorrectQuizIds(quiz, ['b-jp','a-jp','b-jp'], keyFor).join() === 'b-jp,a-jp')
  check('MCQ excludes other folders', incorrectQuizIds(quiz, ['a-en','c-jp'], keyFor).length === 0)
  check('MCQ previous history unchanged', quizHistoryScore(quiz).attempted === 4)
  let typed: TypedHistory = new Map()
  typed = submitTypedAnswer(changeTypedAnswer(typed, 'a-jp', 'bad'), 'a-jp', ['地理'])
  typed = submitTypedAnswer(changeTypedAnswer(typed, 'b-jp', '今日'), 'b-jp', ['今日'])
  typed = changeTypedAnswer(typed, 'c-jp', 'draft')
  typed = submitTypedAnswer(changeTypedAnswer(typed, 'outside', 'bad'), 'outside', ['今日'])
  check('Typed retries only incorrect submitted answers', incorrectTypedIds(typed, full).join() === 'a-jp')
  check('Typed duplicates and drafts excluded', incorrectTypedIds(typed, ['c-jp','a-jp','a-jp']).join() === 'a-jp')
  check('Typed history unchanged', typedAnswerScore(typed, full).attempted === 2)
  check('Generic missing result excluded', incorrectStudyIds(['a','b'], id => id === 'a' ? 'incorrect' : undefined).join() === 'a')
  check('Normal pool deduplicated', retryStudyPool(['a','a','b'], null).join() === 'a,b')
  check('Retry pool intersects selected cards in retry order', retryStudyPool(full, ['b-jp','outside','a-jp','b-jp']).join() === 'b-jp,a-jp')
  check('Empty retry does not silently restore full pool', retryStudyPool(full, []).length === 0)
  const state = { session: { ...createStudySession(full), currentId: 'd-jp', revealed: true }, finished: true, studied: new Set(full), completed: new Set(full), seen: new Set(full), restartCount: 4, motion: 5, direction: -1 as -1 | 1, retryIds: null as readonly string[] | null, retryRound: 0 }
  const round = startStudyRetry(state, missed)
  check('Starts at first missed card', round.session.currentId === 'a-jp' && round.session.queue.join() === missed.join())
  check('Fresh round state and history epoch', !round.finished && !round.session.revealed && round.restartCount === 5 && !round.studied.size && !round.completed.size)
  check('Round animation and seen reset', round.motion === 6 && round.direction === 1 && [...round.seen].join() === 'a-jp')
  check('First retry numbered', round.retryRound === 1)
  check('No retry before completion', startStudyRetry(round, missed) === round)
  check('No retry for no misses', startStudyRetry(state, []) === state)
  check('Original state untouched', state.session.queue.length === 5 && state.studied.size === 5 && state.restartCount === 4)
  const second = startStudyRetry({ ...round, finished: true }, ['b-jp','c-jp'])
  check('Repeated retry cannot expand previous round', second.retryRound === 2 && second.session.queue.join() === 'b-jp')
  check('Repeated retry clears history epoch', second.restartCount === 6)
  const back = resumeStudyCompletion({ ...second, finished: true })
  check('Go back keeps current retry scope and epoch', !back.finished && back.retryRound === 2 && back.restartCount === second.restartCount && back.retryIds === second.retryIds)
  const restarted = restartStudyRound(second, full)
  check('Restart restores full selected pool', restarted.session.queue.join() === full.join() && restarted.retryIds === null && restarted.retryRound === 0)
  check('Restart clears round progress', restarted.restartCount === 7 && !restarted.finished && restarted.studied.size === 0)
  check('Restart respects changed selection', restartStudyRound(second, ['c-jp']).session.queue.join() === 'c-jp')
  check('Normal restart retains queue order', restartStudyRound(state, ['outside']).session.queue.join() === full.join())
  return { passed, failed }
}
