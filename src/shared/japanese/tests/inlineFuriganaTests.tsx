import { renderToStaticMarkup } from 'react-dom/server'
import InlineFuriganaText from '../InlineFuriganaText'
import { getInlineFuriganaPlainText as plain, getInlineFuriganaReading as reading, parseInlineFurigana as parse } from '../inlineFurigana'

export function runInlineFuriganaTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) { if (condition) passed++; else { failed++; console.error(label) } }
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  check('Per-kanji inline', same(parse('余[よ]韻[いん]'), [{text:'余',reading:'よ'},{text:'韻',reading:'いん'}]))
  check('Consecutive readings', same(parse('余韻[よ][いん]'), parse('余[よ]韻[いん]')))
  check('Grouped irregular', same(parse('今日[きょう]'), [{text:'今日',reading:'きょう'}]))
  check('Grouped triple', same(parse('日本語[にほんご]'), [{text:'日本語',reading:'にほんご'}]))
  check('Separated runs', plain('木[こ]漏[も]れ日[び]') === '木漏れ日')
  check('Okurigana retained', reading('食[た]べる') === 'たべる')
  check('Embedded sentence', plain('雨[あめ]が降[ふ]りそうです。') === '雨が降りそうです。')
  check('Sentence reading', reading('雨[あめ]が降[ふ]りそうです。') === 'あめがふりそうです。')
  check('Mixed language', plain('Verb + 場[ば]合[あい] (if)') === 'Verb + 場合 (if)')
  check('Plain unannotated Japanese', reading('日本語') === '日本語')
  check('Plain English', plain('While doing [optional]') === 'While doing [optional]')
  check('Empty', same(parse(''), []))
  check('Whitespace exact', plain('  今日[きょう]\nです  ') === '  今日\nです  ')
  check('Iteration mark', reading('人々[ひと][びと]') === 'ひとびと')
  check('Astral kanji', reading('𠮷[よし]') === 'よし')
  check('Kana reading in katakana', reading('雨[アメ]') === 'アメ')
  check('Decomposed reading', reading('風[かせ\u3099]').normalize('NFC') === 'かぜ')
  check('Literal non-kana brackets', plain('語[noun]') === '語[noun]')
  check('Unattached brackets literal', plain('[かな]') === '[かな]')
  check('Missing closing bracket literal', plain('今日[きょう') === '今日[きょう')
  check('Empty bracket literal', plain('雨[]') === '雨[]')
  check('Ambiguous count literal', plain('図書館[と][しょ]') === '図書館[と][しょ]')
  check('Surplus count literal', plain('島[し][ま]') === '島[し][ま]')
  check('Resume after invalid group', plain('島[し][ま] と 雨[あめ]') === '島[し][ま] と 雨')
  check('Escaped bracket literal', plain('雨\\[あめ]') === '雨[あめ]')
  check('Markdown link not treated as ruby', plain('説明[こちら](https://example.test)') === '説明[こちら](https://example.test)')
  check('Markup characters preserved', plain('**雨[あめ]**') === '**雨**')
  const show = renderToStaticMarkup(<InlineFuriganaText text="今日[きょう]" showFurigana />)
  const hide = renderToStaticMarkup(<InlineFuriganaText text="今日[きょう]" showFurigana={false} />)
  check('Rendered ruby and rt', show.includes('<ruby lang="ja">今日<rt>きょう</rt></ruby>'))
  check('Hidden reading omits annotations', hide.includes('今日') && !hide.includes('きょう') && !hide.includes('<ruby'))
  check('Markup escaped', renderToStaticMarkup(<InlineFuriganaText text="<script>雨[あめ]</script>" />).includes('&lt;script&gt;'))
  return { passed, failed }
}
