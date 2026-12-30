import type { KanjiComponent } from './kanjiReferenceTypes'
import { KANJI_COMPONENT_CORRECTIONS } from './kanjiComponentCorrections'

/** Presentation model: source-specific part and occurrence numbers are not
 * exposed to learners. Stroke sets reference the original diagram unchanged. */
export interface NormalizedKanjiComponent {
  readonly element:string|null
  readonly original?:string
  readonly strokes:readonly number[]
  readonly children:readonly NormalizedKanjiComponent[]
}
const orderedStrokes=(strokes:readonly number[])=>[...new Set(strokes)].sort((a,b)=>a-b)
const strokeKey=(strokes:readonly number[])=>orderedStrokes(strokes).join(',')

/** Only merge explicit split parts in the same sibling scope. A number
 * distinguishes multiple split occurrences (e.g. 圖). Ambiguous, incomplete
 * or overlapping candidates remain separate; identical unsplit glyphs never
 * merge by name alone. */
function mergeSplitParts(nodes:readonly KanjiComponent[]):readonly KanjiComponent[]{
  const groups=new Map<string,number[]>()
  nodes.forEach((node,index)=>{
    if(!node.element||!node.part||!/^([1-9]\d*)$/.test(node.part))return
    const key=JSON.stringify([node.element,node.number??null])
    const indices=groups.get(key)??[]
    indices.push(index)
    groups.set(key,indices)
  })
  const replacements=new Map<number,KanjiComponent>()
  const removed=new Set<number>()
  for(const indices of groups.values()){
    if(indices.length<2)continue
    const parts=indices.map(i=>nodes[i])
    const numbers=parts.map(node=>Number(node.part)).sort((a,b)=>a-b)
    const originals=new Set(parts.flatMap(node=>node.original?[node.original]:[]))
    const strokes=parts.flatMap(node=>node.strokes)
    if(numbers.some((number,i)=>number!==i+1)||originals.size>1||new Set(strokes).size!==strokes.length)continue
    const first=parts[0]
    replacements.set(indices[0],{
      element:first.element,original:[...originals][0],number:first.number,
      strokes:orderedStrokes(strokes),children:parts.flatMap(node=>node.children)
    })
    indices.slice(1).forEach(i=>removed.add(i))
  }
  return nodes.flatMap((node,i)=>removed.has(i)?[]:[replacements.get(i)??node])
}
function correctedElement(character:string,node:KanjiComponent):string|null {
  if(node.element!==null)return node.element
  const key=strokeKey(node.strokes)
  return KANJI_COMPONENT_CORRECTIONS.find(c=>c.character===character&&strokeKey(c.strokes)===key)?.element??null
}

/** Pure normalization, never mutates the validated, cached reference data.
 * Anonymous wrappers are redundant only when their children cover every
 * stroke; retain partially described groups so their geometry is not lost. */
export function normalizeKanjiComponents(character:string,components:readonly KanjiComponent[]):readonly NormalizedKanjiComponent[]{
  function walk(nodes:readonly KanjiComponent[],parent:string):NormalizedKanjiComponent[]{
    return mergeSplitParts(nodes).flatMap(node=>{
      const element=correctedElement(character,node)
      const self=element!==null&&(element===character||element===parent)
      const children=walk(node.children,self||element===null?parent:element)
      if(self)return children
      const strokes=orderedStrokes(node.strokes)
      if(element===null&&!node.original&&children.length&&strokeKey(children.flatMap(child=>child.strokes))===strokeKey(strokes))return children
      return [{element,original:node.original,strokes,children}]
    })
  }
  return walk(components,character)
}
