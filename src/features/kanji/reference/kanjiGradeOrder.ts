import type { KanjiMetadata } from './kanjiReferenceTypes'

/** Grades 1–6, then remaining school jōyō (code 8).
 * Name kanji (9/10) and unspecified grades are not school grades. */
export function schoolGrade(metadata:KanjiMetadata|undefined):number|undefined {
  const grade=metadata?.grade
  return grade!==undefined&&grade<=8?grade:undefined
}
export function gradeLabel(metadata:KanjiMetadata|undefined):string {
  const grade=metadata?.grade
  return grade===8?'Secondary school':grade===9||grade===10?'Name kanji':grade?'Grade '+grade:'Not specified'
}
/** Unknown/non-school characters are always last; descending reverses known
 * grades only. Same-grade tie-break: ascending stroke count then code point.
 * No claim of an official lesson order inside a grade. */
export function compareKanjiGrade(a:string,b:string,catalog:ReadonlyMap<string,KanjiMetadata>,direction:'asc'|'desc'='asc'):number {
  const left=catalog.get(a),right=catalog.get(b)
  const ga=schoolGrade(left),gb=schoolGrade(right)
  if(ga!==gb) {
    if(ga===undefined)return 1
    if(gb===undefined)return -1
    return (ga-gb)*(direction==='asc'?1:-1)
  }
  const stroke=(left?.strokeCount??Infinity)-(right?.strokeCount??Infinity)
  return stroke||((a.codePointAt(0)??0)-(b.codePointAt(0)??0))
}
/** Kangxi Radical Unicode block represents the classical radical number;
 * KanjiVG may show a different in-character form or classification. */
export function classicalRadicalSymbol(number:number):string {
  if(!Number.isInteger(number)||number<1||number>214)throw new Error('Invalid classical radical number.')
  return String.fromCodePoint(0x2f00+number-1)
}
