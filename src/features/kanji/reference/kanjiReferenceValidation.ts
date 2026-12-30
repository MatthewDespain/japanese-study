import { isKanjiCharacter } from '../domain/kanjiIdentity'
import type { KanjiComponent, KanjiDiagram, KanjiGrade, KanjiMetadata, KanjiReferenceManifest, RadicalClassification, ReferenceSourceVersion } from './kanjiReferenceTypes'

const grades=new Set<number>([1,2,3,4,5,6,8,9,10])
const classifications=new Set<string>(['general','jis','nelson','tradit'])
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max
const invalid=(message:string):never=>{throw new Error('Invalid Kanji reference data: '+message)}
function parseSource(value:unknown):ReferenceSourceVersion {
  if(!object(value)||typeof value.version!=='string'||!value.version.trim()||value.version.length>120||
    typeof value.sha256!=='string'||!/^([a-f0-9]{64})$/.test(value.sha256)||!integer(value.count,1,100000))return invalid('source manifest')
  return Object.freeze({version:value.version,sha256:value.sha256,count:value.count})
}
export function parseReferenceManifest(value:unknown):KanjiReferenceManifest {
  if(!object(value)||(value.schemaVersion!==1&&value.schemaVersion!==2)||!Array.isArray(value.diagramCharacters))return invalid('manifest format')
  const metadata=parseSource(value.metadata),diagrams=parseSource(value.diagrams)
  const characters=value.diagramCharacters
  if(characters.length!==diagrams.count||!characters.every(isKanjiCharacter)||new Set(characters).size!==characters.length)
    return invalid('diagram index')
  const storage=value.diagramStorage
  if(storage!==undefined&&(!object(storage)||storage.kind!=='packed-v1'||storage.shardSize!==128||
    characters.some((c,i)=>i>0&&(c.codePointAt(0)??0)<=(characters[i-1].codePointAt(0)??0))))return invalid('diagram storage layout')
  const rawWarnings=value.radicalWarnings
  if(rawWarnings!==undefined&&(!Array.isArray(rawWarnings)||rawWarnings.length>100000))return invalid('radical warnings')
  const indexed=new Set(characters)
  const radicalWarnings=Array.isArray(rawWarnings)?rawWarnings.map(row=>{
    if(!object(row)||!isKanjiCharacter(row.character)||!indexed.has(row.character)||
        typeof row.groupId!=='string'||!row.groupId||row.groupId.length>320||
        typeof row.reason!=='string'||!row.reason||row.reason.length>1000)return invalid('radical warning')
    return Object.freeze({character:row.character,groupId:row.groupId,reason:row.reason})
  }):[]
  return Object.freeze({schemaVersion:value.schemaVersion,metadata,diagrams,diagramCharacters:Object.freeze([...characters]),...(storage===undefined?{}:{diagramStorage:Object.freeze({kind:'packed-v1' as const,shardSize:128 as const})}),radicalWarnings:Object.freeze(radicalWarnings)})
}
export function parseMetadataCatalog(value:unknown,expectedCount:number,version=1):ReadonlyMap<string,KanjiMetadata> {
  if(!Array.isArray(value)||value.length!==expectedCount)return invalid('metadata count')
  const result=new Map<string,KanjiMetadata>()
  for(const row of value) {
    if(!object(row)||!isKanjiCharacter(row.character)||result.has(row.character)||!integer(row.strokeCount,1,128)||
      !integer(row.radicalNumber,1,214)||(version===2&&row.frequencyRank===undefined)||(row.frequencyRank!==undefined&&row.frequencyRank!==null&&!integer(row.frequencyRank,1,2501))||(row.grade!==undefined&&!grades.has(row.grade as number)))return invalid('metadata row')
    result.set(row.character,Object.freeze({character:row.character,strokeCount:row.strokeCount,radicalNumber:row.radicalNumber,
      ...(row.frequencyRank===undefined?{}:{frequencyRank:row.frequencyRank as number|null}),
      ...(row.grade===undefined?{}:{grade:row.grade as KanjiGrade})}))
  }
  return result
}
/** Only plain SVG path geometry is accepted, never HTML, attributes, URLs or
 * executable SVG. Rendering must create native path nodes from these values. */
function validPath(value:unknown):value is string {
  return typeof value==='string'&&value.length<=10000&&/^[Mm][\s,.0-9+\-eEMmLlHhVvCcSsQqTtAaZz]+$/.test(value)&&/\d/.test(value)
}
export function parseKanjiDiagram(value:unknown,character:string,version=1):KanjiDiagram {
  if(!object(value)||!isKanjiCharacter(character)||value.character!==character||
      !Array.isArray(value.viewBox)||value.viewBox.length!==4||!value.viewBox.every(n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=10000)||
      value.viewBox[2]<=0||value.viewBox[3]<=0||!Array.isArray(value.paths)||value.paths.length<1||
      value.paths.length>128||!value.paths.every(validPath)||!Array.isArray(value.radicals)||value.radicals.length>128)return invalid('diagram')
  const paths:readonly string[]=Object.freeze([...value.paths])
  const radicals=value.radicals.map(row=>{
    if(!object(row)||(row.element!==null&&(typeof row.element!=='string'||!row.element.trim()||Array.from(row.element).length>8))||
        typeof row.classification!=='string'||!classifications.has(row.classification)||!Array.isArray(row.strokes)||
        !row.strokes.length||!row.strokes.every(n=>integer(n,1,paths.length))||new Set(row.strokes).size!==row.strokes.length)
      return invalid('radical component')
    return Object.freeze({element:row.element as string|null,classification:row.classification as RadicalClassification,strokes:Object.freeze([...row.strokes].sort((a,b)=>a-b))})
  })
  let groups=0
  function component(row:unknown,depth:number,parent?:ReadonlySet<number>):KanjiComponent {
    if(++groups>1024||depth>64||!object(row)||(row.element!==null&&(typeof row.element!=='string'||!row.element.trim()||Array.from(row.element).length>8))||
      !Array.isArray(row.strokes)||!row.strokes.length||!row.strokes.every(n=>integer(n,1,paths.length)&&(!parent||parent.has(n)))||
      new Set(row.strokes).size!==row.strokes.length||!Array.isArray(row.children))return invalid('component hierarchy')
    const attributes:Record<string,string>={}
    for(const key of ['original','part','number','position']){
      const v=row[key]
      if(v!==undefined){if(typeof v!=='string'||!v.trim()||v.length>32)return invalid('component attribute');attributes[key]=v}
    }
    return Object.freeze({element:row.element as string|null,...attributes,strokes:Object.freeze([...row.strokes]),children:Object.freeze(row.children.map(child=>component(child,depth+1,new Set(row.strokes as number[]))))})
  }
  if((version===2||value.components!==undefined)&&!Array.isArray(value.components))return invalid('components')
  const components=Array.isArray(value.components)?Object.freeze(value.components.map(row=>component(row,1))):undefined
  const rawNumbers=value.strokeNumbers
  if((version===2||rawNumbers!==undefined)&&(!Array.isArray(rawNumbers)||rawNumbers.length!==paths.length||!rawNumbers.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=10000))))return invalid('stroke numbering')
  const strokeNumbers=Array.isArray(rawNumbers)?Object.freeze(rawNumbers.map(p=>Object.freeze([...p]) as readonly [number,number])):undefined
  return Object.freeze({character,components,strokeNumbers,viewBox:Object.freeze([...value.viewBox]) as unknown as KanjiDiagram['viewBox'],paths,radicals:Object.freeze(radicals)})
}

/** A pack is exactly a consecutive slice of the pinned manifest. Validate all
 * records before caching; mismatched/missing rows cannot be silently used. */
export function parseDiagramPack(value:unknown,characters:readonly string[],version=1):ReadonlyMap<string,KanjiDiagram> {
  if(!Array.isArray(value)||value.length!==characters.length||characters.length<1||characters.length>128)
    return invalid('diagram pack count')
  return new Map(characters.map((character,index)=>[character,parseKanjiDiagram(value[index],character,version)]))
}
