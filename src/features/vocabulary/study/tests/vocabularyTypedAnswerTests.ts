import { vocabularyAcceptedAnswers } from '../adapters/vocabularyTypedAnswer'
import { matchesTypedAnswer } from '../../../../shared/study/engine/typedAnswer'
export function runVocabularyTypedAnswerTests() {
  let passed = 0, failed = 0
  function check(label: string, ok: boolean) { if (ok) passed++; else { failed++; console.error(label) } }
  const answer = (japanese: string, furigana: string) => vocabularyAcceptedAnswers({ japanese, furigana })
  check('Individual readings', answer('余韻','[よ][いん]').join() === '余韻,よいん')
  check('Grouped readings', answer('今日','[きょう]').join() === '今日,きょう')
  check('Okurigana', answer('楽しむ','[たの]しむ').join() === '楽しむ,たのしむ')
  check('Multiple kanji groups', answer('木漏れ日','[こ][も]れ[び]').join() === '木漏れ日,こもれび')
  check('Kana only', answer('テレビ','').join() === 'テレビ')
  check('No guessed readings', answer('地理','').join() === '地理')
  check('Malformed reading rejected', answer('図書館','[としょ][かん]').join() === '図書館')
  check('Mismatched okurigana rejected', answer('楽しむ','[たの]しい').join() === '楽しむ')
  check('Repeated spelling deduped', answer('こんにちは','こんにちは').join() === 'こんにちは')
  check('No partial kanji substitutions', !matchesTypedAnswer('地り', answer('地理','[ち][り]')))
  check('No romanized answer', !matchesTypedAnswer('tanoshimu', answer('楽しむ','[たの]しむ')))
  check('Correct full kana', matchesTypedAnswer('たのしむ', answer('楽しむ','[たの]しむ')))
  return { passed, failed }
}
