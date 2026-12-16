import { parseFurigana, getPlainReading } from '../furigana'

export function runFuriganaTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) { if (condition) passed++; else { failed++; console.error(label) } }
  const matches = (word: string, reading: string, expected: unknown) => JSON.stringify(parseFurigana(word, reading)) === JSON.stringify(expected)
  check('Individual kanji', matches('余韻', '[よ][いん]', [{text:'余',reading:'よ'},{text:'韻',reading:'いん'}]))
  check('Irregular whole word', matches('今日', '[きょう]', [{text:'今日',reading:'きょう'}]))
  check('Three individual kanji', matches('図書館', '[と][しょ][かん]', [{text:'図',reading:'と'},{text:'書',reading:'しょ'},{text:'館',reading:'かん'}]))
  check('Three grouped kanji', matches('図書館', '[としょかん]', [{text:'図書館',reading:'としょかん'}]))
  check('Okurigana', matches('楽しむ', '[たの]しむ', [{text:'楽',reading:'たの'},{text:'し'},{text:'む'}]))
  check('Separated runs', matches('木漏れ日', '[こ][も]れ[び]', [{text:'木',reading:'こ'},{text:'漏',reading:'も'},{text:'れ'},{text:'日',reading:'び'}]))
  check('Iteration mark', matches('人々', '[ひと][びと]', [{text:'人',reading:'ひと'},{text:'々',reading:'びと'}]))
  check('Reject ambiguous grouping', parseFurigana('図書館', '[としょ][かん]') === null)
  check('Reject surplus brackets', parseFurigana('島', '[し][ま]') === null)
  check('Reject empty annotation', parseFurigana('島', '[]') === null)
  check('Reject missing bracket', parseFurigana('島', '[しま') === null)
  check('Reject wrong okurigana', parseFurigana('楽しむ', '[たの]む') === null)
  check('Reject non-kana annotation', parseFurigana('島', '[island]') === null)
  check('Plain reading strips all brackets', getPlainReading('[よ][いん]') === 'よいん')
  return { passed, failed }
}
