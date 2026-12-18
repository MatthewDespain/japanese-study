import { rememberQuestion, answerRememberedQuestion, quizHistoryScore, unansweredStudyCount } from '../engine/quizHistory'
import type { QuizHistory } from '../engine/quizHistory'
const question = { correctId: 'a', choices: [{id:'a',label:'A',keys:['a']},{id:'b',label:'B',keys:['b']}] }
export function runQuizHistoryTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) { if (condition) passed++; else { failed++; console.error(label) } }
  const empty: QuizHistory = new Map()
  const first = rememberQuestion(empty,'1',()=>question)
  check('Initial question cached', first.get('1')?.question === question)
  check('Invalid selection ignored', answerRememberedQuestion(first,'1','x') === first)
  const answered = answerRememberedQuestion(first,'1','b')
  check('Wrong choice retained', answered.get('1')?.selected === 'b')
  check('Original immutable', first.get('1')?.selected === null)
  const second = rememberQuestion(answered,'2',()=>question)
  check('Previous question not rebuilt', rememberQuestion(second,'1',()=>null) === second)
  check('Previous choice retained', second.get('1')?.selected === 'b')
  check('Repeat submission ignored', answerRememberedQuestion(second,'1','a') === second)
  const both = answerRememberedQuestion(second,'2','a')
  check('Correct and incorrect counted once', quizHistoryScore(both).attempted === 2 && quizHistoryScore(both).correct === 1)
  check('Unanswered excluded', quizHistoryScore(rememberQuestion(both,'3',()=>question)).attempted === 2)
  check('Fallback excluded', quizHistoryScore(rememberQuestion(both,'4',()=>null)).attempted === 2)
  check('Restart clears history', quizHistoryScore(empty).attempted === 0)
  check('Score only selected cards', quizHistoryScore(both, ['2']).attempted === 1 && quizHistoryScore(both, ['2']).correct === 1)
  check('Scope deduplicates IDs', quizHistoryScore(both, ['2','2']).attempted === 1)
  check('Missing question excluded from score', quizHistoryScore(both, ['3']).attempted === 0)
  check('Unanswered counts skipped and unseen cards', unansweredStudyCount(['1','2','3','4'], 2) === 2)
  check('Unanswered deduplicates selected IDs', unansweredStudyCount(['1','1','2'], 1) === 1)
  check('No negative unanswered count', unansweredStudyCount(['1'], 2) === 0)
  return { passed, failed }
}
