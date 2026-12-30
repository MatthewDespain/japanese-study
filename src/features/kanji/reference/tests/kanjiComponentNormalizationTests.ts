import { normalizeKanjiComponents } from '../normalizeKanjiComponents'
import type { KanjiComponent } from '../kanjiReferenceTypes'
import { KANJI_COMPONENT_CORRECTIONS } from '../kanjiComponentCorrections'

const node=(element:string|null,strokes:readonly number[],children:readonly KanjiComponent[]=[],attributes:Partial<KanjiComponent>={}):KanjiComponent=>({element,strokes,children,...attributes})
export function runKanjiComponentNormalizationTests(){
  let passed=0;const failures:string[]=[]
  const check=(name:string,ok:boolean)=>{if(ok)passed++;else failures.push(name)}
  const normalize=(nodes:readonly KanjiComponent[],character='語')=>normalizeKanjiComponents(character,nodes)
  const split=[node('口',[3,1],[node('一',[1])],{part:'1'}),node('木',[2]),node('口',[5],[node('丨',[5])],{part:'2'})]
  const original=JSON.stringify(split)
  const merged=normalize(split)
  check('Interrupted portions merge into one node in first occurrence order',merged.length===2&&merged[0].element==='口'&&merged[1].element==='木')
  check('Merged stroke indices retain exact union and canonical order',merged[0].strokes.join()==='1,3,5')
  check('Children from each part retained',merged[0].children.map(c=>c.element).join()==='一,丨')
  check('Source hierarchy stays intact and presentation is deterministic',JSON.stringify(split)===original&&JSON.stringify(merged)===JSON.stringify(normalize(split)))
  check('Technical part and number fields not exposed',!('part' in merged[0])&&!('number' in merged[0]))
  const repeated=normalize([node('木',[1,2]),node('木',[3,4]),node('木',[5,6])],'森')
  check('Truly repeated elements remain separate',repeated.length===3&&repeated.map(c=>c.strokes.join()).join('|')==='1,2|3,4|5,6')
  const numbered=normalize([node('口',[1],[],{part:'1',number:'1'}),node('口',[2],[],{part:'1',number:'2'}),node('口',[3],[],{part:'2',number:'1'}),node('口',[4],[],{part:'2',number:'2'}),node('口',[5])],'圖')
  check('Numbered occurrences merge independently of each other and unsplit nodes',numbered.length===3&&numbered.map(c=>c.strokes.join()).join('|')==='1,3|2,4|5')
  check('Incomplete split annotations do not merge',normalize([node('口',[1],[],{part:'1'}),node('口',[2],[],{part:'3'})]).length===2)
  check('Ambiguous duplicate part numbers do not merge',normalize([node('口',[1],[],{part:'1'}),node('口',[2],[],{part:'1'}),node('口',[3],[],{part:'2'})]).length===3)
  check('Overlapping groups do not merge',normalize([node('口',[1,2],[],{part:'1'}),node('口',[2,3],[],{part:'2'})]).length===2)
  check('Conflicting original forms do not merge',normalize([node('口',[1],[],{part:'1',original:'一'}),node('口',[2],[],{part:'2',original:'二'})]).length===2)
  check('Original form on a single part is retained',normalize([node('亻',[1],[],{part:'1',original:'人'}),node('亻',[2],[],{part:'2'})])[0].original==='人')
  check('Splits are normalized recursively within siblings',normalize([node('吾',[1,2],[node('口',[1],[],{part:'1'}),node('口',[2],[],{part:'2'})])])[0].children.length===1)
  check('Different parent scopes are not merged',normalize([node('言',[1],[node('口',[1],[],{part:'1'})]),node('吾',[2],[node('口',[2],[],{part:'2'})])]).every(n=>n.children.length===1))
  check('Split self references disappear when no meaningful children exist',normalize([node('毋',[1,2],[],{part:'1'}),node('毋',[3],[],{part:'2'})],'毋').length===0)
  check('Self wrapper promotes meaningful descendants',normalize([node('語',[1,2],[node('言',[1]),node('吾',[2])])]).map(c=>c.element).join()==='言,吾')
  check('Nested self wrapper promotes children without creating duplicate parent',normalize([node('言',[1],[node('言',[1],[node('一',[1])])])])[0].children[0].element==='一')
  check('Fully described anonymous wrapper flattens',normalize([node(null,[1,2],[node('一',[1]),node('丨',[2])])]).map(n=>n.element).join()==='一,丨')
  const partial=normalize([node(null,[1,2],[node('一',[1])])])[0]
  check('Partly described anonymous wrapper remains with full stroke set',partial.element===null&&partial.strokes.join()==='1,2'&&partial.children.length===1)
  check('Unknown leaf remains visible as geometry',normalize([node(null,[2])])[0].element===null)
  check('Reviewed correction labels exactly 毎 strokes 1 and 2',normalize([node(null,[2,1])],'毎')[0].element==='𠂉')
  check('Correction does not change other stroke groups or kanji',normalize([node(null,[1,3])],'毎')[0].element===null&&normalize([node(null,[1,2])],'母')[0].element===null)
  check('Correction never overwrites an existing source label',normalize([node('人',[1,2])],'毎')[0].element==='人')
  check('Correction preserves nested hierarchy, provenance is documented',normalize([node(null,[1,2],[node('一',[1])])],'毎')[0].children[0].element==='一'&&KANJI_COMPONENT_CORRECTIONS.every(c=>c.source.startsWith('https://')&&!!c.reason))
  const father=normalize([node(null,[1,2]),node(null,[3,4])],'父')
  check('Father labels corrected for exact identified upper and lower groups',father.map(n=>n.element).join()==='八,乂'&&father.map(n=>n.strokes.join()).join('|')==='1,2|3,4')
  check('Father registry leaves unexpected groups and already-labelled groups unchanged',normalize([node(null,[1,3]),node('人',[3,4])],'父').map(n=>n.element).join()===',人')
  return {passed,failed:failures.length,failures}
}
