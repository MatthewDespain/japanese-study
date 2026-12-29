import { formatVocabularyJapaneseInput as format, parseVocabularyJapaneseInput as parse } from '../utils/vocabularyJapaneseInput'

export function runVocabularyJapaneseInputTests(){
  let passed=0,failed=0
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error(label)}}
  const pair=(value:string,japanese:string,furigana:string)=>{const result=parse(value);return result?.japanese===japanese&&result.furigana===furigana}
  check('Inline okurigana converts to existing separated record',pair('楽[たの]しむ','楽しむ','[たの]しむ'))
  check('Per-kanji readings remain independent',pair('余[よ]韻[いん]','余韻','[よ][いん]'))
  check('Grouped consecutive readings remain independent',pair('余韻[よ][いん]','余韻','[よ][いん]'))
  check('Irregular reading covers the entire kanji group',pair('今日[きょう]','今日','[きょう]'))
  check('Unannotated spelling does not require furigana',pair('楽しむ','楽しむ',''))
  check('Kana-only vocabulary has no annotation requirement',pair('ありがとう','ありがとう',''))
  check('Separated kanji groups and kana match legacy format',pair('食[た]べ物[もの]','食べ物','[た]べ[もの]'))
  check('Empty, unmatched and non-kana annotations rejected',['楽[]しむ','楽[たの','楽たの]','楽[enjoy]しむ','かな[かな]'].every(v=>parse(v)===null))
  check('Incomplete kanji annotations cannot silently change spelling',parse('地[ち]理')===null)
  check('Editing valid legacy per-character format renders inline',format({japanese:'余韻',furigana:'[よ][いん]'})==='余[よ]韻[いん]')
  check('Editing valid whole-word reading renders inline',format({japanese:'今日',furigana:'[きょう]'})==='今日[きょう]')
  const old={japanese:'楽しむ',furigana:'たのしむ'}
  check('Unchanged legacy reading survives even when not alignable',JSON.stringify(parse(format(old),old))===JSON.stringify(old))
  check('Legacy reading can be replaced explicitly',parse('楽[たの]しむ',old)?.furigana==='[たの]しむ')
  check('Legacy reading can be removed explicitly',parse('楽しむ',old)?.furigana==='')
  check('Existing kana-only reading retained when unchanged',parse('かな',{japanese:'かな',furigana:'かな'})?.furigana==='かな')
  return {passed,failed}
}
