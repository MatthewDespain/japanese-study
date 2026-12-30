import { isKanjiCharacter } from '../domain/kanjiIdentity'
import { parseDiagramPack, parseKanjiDiagram, parseMetadataCatalog, parseReferenceManifest } from './kanjiReferenceValidation'
import type { KanjiDiagram, KanjiMetadata, KanjiReferenceManifest, KanjiReferenceProvider, ReferenceResult } from './kanjiReferenceTypes'

export const KANJI_REFERENCE_SOURCES=Object.freeze({
  metadata:{name:'KANJIDIC2',copyright:'James William Breen and the Electronic Dictionary Research and Development Group (EDRDG)',url:'https://www.edrdg.org/wiki/KANJIDIC_Project.html',license:'CC BY-SA 4.0',licenseUrl:'https://www.edrdg.org/edrdg/licence.html'},
  diagrams:{name:'KanjiVG',copyright:'Ulrich Apel and contributors',url:'https://kanjivg.tagaini.net/',license:'CC BY-SA 3.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/3.0/'}
})
export function kanjiCodepoint(character:string):string {
  if(!isKanjiCharacter(character))throw new Error('Expected exactly one kanji character.')
  return character.codePointAt(0)!.toString(16).padStart(5,'0')
}

type ReadAsset=(relativePath:string)=>Promise<unknown>
/** Single-flight metadata/manifest promises and bounded LRU diagrams.
 * Errors are never cached; missing diagrams are resolved from the index.
 * A provider instance pins an immutable manifest until explicitly replaced. */
export function createKanjiReferenceProvider(readAsset:ReadAsset,diagramLimit=128):KanjiReferenceProvider {
  if(!Number.isSafeInteger(diagramLimit)||diagramLimit<1)throw new Error('Invalid diagram cache limit.')
  let manifestPromise:Promise<KanjiReferenceManifest>|undefined
  let catalogPromise:Promise<ReadonlyMap<string,KanjiMetadata>>|undefined
  let available:Map<string,number>|undefined
  const packs=new Map<number,ReadonlyMap<string,KanjiDiagram>>()
  const pendingPacks=new Map<number,Promise<ReadonlyMap<string,KanjiDiagram>>>()
  const diagrams=new Map<string,KanjiDiagram>()
  const pending=new Map<string,Promise<KanjiDiagram|null>>()
  function manifest() {
    if(!manifestPromise)manifestPromise=readAsset('manifest.json').then(parseReferenceManifest).then(value=>{
      available=new Map(value.diagramCharacters.map((character,index)=>[character,index]))
      return value
    }).catch(error=>{manifestPromise=undefined;throw error})
    return manifestPromise
  }
  function catalog() {
    if(!catalogPromise)catalogPromise=manifest().then(async m=>parseMetadataCatalog(await readAsset('v'+m.schemaVersion+'/metadata/'+m.metadata.sha256+'.json'),m.metadata.count,m.schemaVersion))
      .catch(error=>{catalogPromise=undefined;throw error})
    return catalogPromise
  }
  function pack(m:KanjiReferenceManifest,index:number):Promise<ReadonlyMap<string,KanjiDiagram>> {
    const size=m.diagramStorage!.shardSize,id=Math.floor(index/size)
    const cached=packs.get(id)
    if(cached){packs.delete(id);packs.set(id,cached);return Promise.resolve(cached)}
    const existing=pendingPacks.get(id)
    if(existing)return existing
    const promise=readAsset('v'+m.schemaVersion+'/diagram-packs/'+m.diagrams.sha256+'/'+String(id).padStart(5,'0')+'.json')
      .then(value=>parseDiagramPack(value,m.diagramCharacters.slice(id*size,(id+1)*size),m.schemaVersion)).then(result=>{
        packs.set(id,result)
        if(packs.size>4)packs.delete(packs.keys().next().value!)
        return result
      }).finally(()=>pendingPacks.delete(id))
    pendingPacks.set(id,promise)
    return promise
  }
  async function diagram(character:string) {
    const key=kanjiCodepoint(character)
    const cached=diagrams.get(character)
    if(cached){diagrams.delete(character);diagrams.set(character,cached);return cached}
    const existing=pending.get(character)
    if(existing)return existing
    const promise=manifest().then(async m=>{
      const index=available?.get(character)
      if(index===undefined)return null
      const result=m.diagramStorage?(await pack(m,index)).get(character)!:
        parseKanjiDiagram(await readAsset('v'+m.schemaVersion+'/diagrams/'+m.diagrams.sha256+'/'+key+'.json'),character,m.schemaVersion)
      diagrams.set(character,result)
      if(diagrams.size>diagramLimit)diagrams.delete(diagrams.keys().next().value!)
      return result
    }).finally(()=>pending.delete(character))
    pending.set(character,promise)
    return promise
  }
  return {manifest,catalog,diagram}
}
export function createLocalKanjiReferenceProvider(base=import.meta.env.BASE_URL) {
  const root=base.replace(/\/$/,'')+'/kanji-reference/'
  return createKanjiReferenceProvider(async path=>{
    const response=await fetch(root+path)
    if(!response.ok)throw new Error('Reference asset unavailable ('+response.status+'). Install the local Kanji reference dataset.')
    // A missing asset may be served Vite's HTML fallback with status 200.
    if(!response.headers.get('content-type')?.includes('application/json'))throw new Error('Kanji reference dataset is not installed or the asset is invalid.')
    return response.json()
  })
}
async function result<T>(load:()=>Promise<T|null|undefined>):Promise<ReferenceResult<T>> {
  try{const value=await load();return value==null?{kind:'missing'}:{kind:'ready',value}}
  catch(error){return {kind:'unavailable',message:error instanceof Error?error.message:String(error)}}
}
export function lookupKanjiMetadata(provider:KanjiReferenceProvider,character:string) {
  return result(async()=>{kanjiCodepoint(character);return (await provider.catalog()).get(character)})
}
export function lookupKanjiDiagram(provider:KanjiReferenceProvider,character:string) {
  return result(()=>provider.diagram(character))
}
