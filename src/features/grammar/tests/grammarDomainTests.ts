import { FORMATION_CATEGORIES } from '../data/formationCategories'
import { JLPT_LEVELS } from '../data/jlptLevels'
import { findDuplicateGrammarName, getGrammarJapaneseAnswer, matchesGrammarJapaneseAnswer, normalizeGrammarName } from '../domain/grammarIdentity'
import { validateGrammarEntry, validateGrammarInput } from '../domain/grammarValidation'
import type { GrammarInput } from '../types/grammar'

export function runGrammarDomainTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) { if (condition) passed++; else { failed++; console.error(label) } }
  const input: GrammarInput = { grammar: '〜ながら', meaning: 'While doing', formations: [{id:'f1',category:'verb',rule:'Verb stem + ながら'}], examples: [] }
  const entry = { ...input, id:'g1', createdAt:1, updatedAt:2 }
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const issue = (value: unknown, path: string, code?: string) => {
    const result = validateGrammarInput(value)
    return !result.ok && result.issues.some(i => i.path === path && (!code || i.code === code))
  }
  const entryIssue = (value: unknown, path: string) => {
    const result = validateGrammarEntry(value)
    return !result.ok && result.issues.some(i => i.path === path)
  }
  check('Approved category IDs', same(FORMATION_CATEGORIES.map(c => c.id), ['noun','i-adjective','na-adjective','verb','phrase','exceptions','custom']))
  check('JLPT N5–N1', same(JLPT_LEVELS, ['N5','N4','N3','N2','N1']))
  check('Minimum valid entry', validateGrammarInput(input).ok)
  check('Optional examples default empty', (() => {const result=validateGrammarInput({...input,examples:undefined});return result.ok && same(result.value.examples,[])})())
  check('Missing name', issue({...input,grammar:undefined}, 'grammar','required'))
  check('Blank name', issue({...input,grammar:'  '}, 'grammar','required'))
  check('Wrong name type', issue({...input,grammar:123}, 'grammar','invalid-type'))
  check('Blank meaning', issue({...input,meaning:''}, 'meaning','required'))
  check('Missing formations default empty', (()=>{const r=validateGrammarInput({...input,formations:undefined});return r.ok && r.value.formations.length===0})())
  check('Empty formations accepted', validateGrammarInput({...input,formations:[]}).ok)
  check('Wrong formation type', issue({...input,formations:{}}, 'formations','invalid-type'))
  check('Sparse formation list rejected', issue({...input,formations:new Array(1)}, 'formations.0','invalid-type'))
  check('Null rule row', issue({...input,formations:[null]}, 'formations.0','invalid-type'))
  check('Invalid category', issue({...input,formations:[{id:'f1',category:'other',rule:'x'}]}, 'formations.0.category','invalid-value'))
  check('Blank formation text', issue({...input,formations:[{id:'f1',category:'verb',rule:'\n'}]}, 'formations.0.rule','required'))
  check('Missing row identifier', issue({...input,formations:[{category:'verb',rule:'x'}]}, 'formations.0.id','required'))
  check('ID not silently trimmed', issue({...input,formations:[{id:' f1',category:'verb',rule:'x'}]}, 'formations.0.id','invalid-value'))
  check('Duplicate formation ID', issue({...input,formations:[input.formations[0],input.formations[0]]}, 'formations.1.id','duplicate-id'))
  check('Multiple rules of same category allowed', validateGrammarInput({...input,formations:[input.formations[0],{...input.formations[0],id:'f2'}]}).ok)
  check('Custom category requires name', issue({...input,formations:[{id:'f1',category:'custom',rule:'x'}]}, 'formations.0.customCategory','required'))
  check('Custom category valid', validateGrammarInput({...input,formations:[{id:'f1',category:'custom',customCategory:'Clause',rule:'x'}]}).ok)
  check('Exceptions category valid', validateGrammarInput({...input,formations:[{id:'f1',category:'exceptions',rule:'いい → よさそうだ\nない → なさそうだ'}]}).ok)
  check('Stale custom label omitted', (()=>{const r=validateGrammarInput({...input,formations:[{...input.formations[0],customCategory:'old'}]});return r.ok && !('customCategory' in r.value.formations[0])})())
  check('Invalid JLPT', issue({...input,jlpt:'N6'}, 'jlpt','invalid-value'))
  check('All JLPT levels valid', JLPT_LEVELS.every(jlpt=>validateGrammarInput({...input,jlpt}).ok))
  check('Example translation optional', validateGrammarInput({...input,examples:[{id:'e1',japanese:'雨[あめ]が降[ふ]る。'}]}).ok)
  check('Blank example sentence', issue({...input,examples:[{id:'e1',japanese:' ',english:'rain'}]}, 'examples.0.japanese','required'))
  check('Invalid example list', issue({...input,examples:'bad'}, 'examples','invalid-type'))
  check('Sparse example list', issue({...input,examples:new Array(1)}, 'examples.0','invalid-type'))
  check('Duplicate example IDs', issue({...input,examples:[{id:'e1',japanese:'x'},{id:'e1',japanese:'y'}]}, 'examples.1.id','duplicate-id'))
  check('Invalid translation type', issue({...input,examples:[{id:'e1',japanese:'x',english:9}]}, 'examples.0.english','invalid-type'))
  check('Invalid optional explanation type', issue({...input,explanation:false}, 'explanation','invalid-type'))
  check('Invalid recall override type', issue({...input,japaneseAnswer:5}, 'japaneseAnswer','invalid-type'))
  check('Null object rejected', issue(null,'','invalid-type'))
  const rich = {...input,grammar:' 〜場[ば]合[あい] ',meaning:'場合[ばあい] in context',formations:[{id:'f2',category:'exceptions',rule:'  **Exception**\n雨[あめ]\n'},{id:'f1',category:'custom',customCategory:' 節[せつ] ',rule:'Rule'}],explanation:'  **Bold**\n- 雨[あめ]\n',examples:[{id:'e2',japanese:'今日[きょう]',english:'Today'},{id:'e1',japanese:'明日[あした]'}]}
  const before=JSON.stringify(rich)
  const normalized=validateGrammarInput(rich)
  check('Annotated text retained', normalized.ok && normalized.value.grammar==='〜場[ば]合[あい]' && normalized.value.meaning===rich.meaning)
  check('Markdown and multiline rule retained exactly', normalized.ok && normalized.value.explanation===rich.explanation && normalized.value.formations[0].rule===rich.formations[0].rule)
  check('Nested row order preserved', normalized.ok && same(normalized.value.formations.map(f=>f.id),['f2','f1']) && same(normalized.value.examples.map(e=>e.id),['e2','e1']))
  check('Input not mutated', JSON.stringify(rich)===before)
  check('Blank optional fields omitted', (()=>{const r=validateGrammarInput({...input,explanation:' ',japaneseAnswer:'',examples:[{id:'e1',japanese:'x',english:' '}]});return r.ok && !('explanation' in r.value) && !('japaneseAnswer' in r.value) && !('english' in r.value.examples[0])})())
  check('Removed fields not persisted', (()=>{const r=validateGrammarInput({...input,usageNotes:'old',relatedGrammarIds:['x'],formations:[{...input.formations[0],additionalInformation:'old'}],examples:[{id:'e1',japanese:'x',notes:'old'}]});return r.ok && !('usageNotes' in r.value) && !('relatedGrammarIds' in r.value) && !('additionalInformation' in r.value.formations[0]) && !('notes' in r.value.examples[0])})())
  check('Name normalization strips annotations', normalizeGrammarName('〜場[ば]合[あい]')===normalizeGrammarName('〜場合'))
  check('Name normalization case and width', normalizeGrammarName('  ＡＢＣ (Hearsay) ')==='abc (hearsay)')
  check('Unicode canonical composition', normalizeGrammarName('か\u3099')===normalizeGrammarName('が'))
  check('Meaningful punctuation remains', normalizeGrammarName('〜なら')!==normalizeGrammarName('なら'))
  check('Meaningful qualifier remains', normalizeGrammarName('〜そうだ (Hearsay)')!==normalizeGrammarName('〜そうだ (Appearance)'))
  check('Different kana preserved for names', normalizeGrammarName('かな')!==normalizeGrammarName('カナ'))
  check('Literal brackets preserved', normalizeGrammarName('語[noun]')==='語[noun]')
  check('Duplicate normalized name', findDuplicateGrammarName('〜ながら  ',[entry])==='g1')
  check('Same name disallowed on add', !validateGrammarInput(input,[entry]).ok)
  check('Same entry allowed on edit', validateGrammarInput(input,[entry],'g1').ok)
  check('Different entry collision rejected on edit', !validateGrammarInput(input,[entry],'g2').ok)
  check('Recall default', getGrammarJapaneseAnswer(input)==='〜ながら')
  check('Legacy override ignored', getGrammarJapaneseAnswer({...input,japaneseAnswer:'〜そうだ'})===input.grammar)
  check('Recall ignores whitespace and tilde variants', matchesGrammarJapaneseAnswer(' ～ な が ら ~ ',input))
  check('Recall preserves meaningful text', !matchesGrammarJapaneseAnswer('そうだ',input))
  check('Blank override defaults', getGrammarJapaneseAnswer({...input,japaneseAnswer:' '})===input.grammar)
  check('Legacy stored recall answer still validates', validateGrammarEntry({...entry,japaneseAnswer:'別'},[entry]).ok)
  check('Valid stored metadata', validateGrammarEntry(entry,[entry]).ok)
  check('Missing entry ID', entryIssue({...entry,id:undefined},'id'))
  check('Invalid created timestamp', entryIssue({...entry,createdAt:-1},'createdAt'))
  check('Invalid updated timestamp', entryIssue({...entry,updatedAt:1.5},'updatedAt'))
  check('Updated before created', entryIssue({...entry,updatedAt:0},'updatedAt'))
  check('Stored duplicate checked against other entry', !validateGrammarEntry(entry,[{...entry,id:'g2'}]).ok)
  return { passed, failed }
}
