import { compareKanjiGrade, classicalRadicalSymbol, gradeLabel } from '../kanjiGradeOrder'
import { createKanjiReferenceProvider, kanjiCodepoint, lookupKanjiDiagram, lookupKanjiMetadata } from '../kanjiReferenceProvider'
import { parseKanjiDiagram, parseMetadataCatalog, parseReferenceManifest } from '../kanjiReferenceValidation'

/** Synthetic fixtures deliberately small; no upstream dataset is required. */
export async function runKanjiReferenceTests() {
  let passed=0;const failures:string[]=[]
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else failures.push(label)}
  const rejects=async(fn:()=>unknown)=>{try{await fn();return false}catch{return true}}
  const rows=[
    {character:'山',grade:1,strokeCount:3,radicalNumber:46},
    {character:'木',grade:1,strokeCount:4,radicalNumber:75},
    {character:'語',grade:2,strokeCount:14,radicalNumber:149},
    {character:'漢',grade:3,strokeCount:13,radicalNumber:85},
    {character:'龍',grade:9,strokeCount:16,radicalNumber:212},
    {character:'鬱',grade:8,strokeCount:29,radicalNumber:192},
    {character:'龘',strokeCount:48,radicalNumber:212}
  ]
  const hashes={metadata:'a'.repeat(64),diagrams:'b'.repeat(64)}
  const manifest={schemaVersion:1,metadata:{version:'fixture',sha256:hashes.metadata,count:rows.length},diagrams:{version:'fixture',sha256:hashes.diagrams,count:3},diagramCharacters:['山','木','𠮷']}
  const geometry=(character:string)=>({character,viewBox:[0,0,109,109],paths:['M1,1 L2,2','M3,3 C4,4 5,5 6,6'],radicals:[{element:'山',classification:'general',strokes:[2,1]}]})
  const calls:string[]=[]
  let failManifest=true,failDiagram=true,failCatalog=false
  const reader=async(path:string)=>{
    calls.push(path)
    if(path==='manifest.json'){if(failManifest)throw new Error('missing manifest');return manifest}
    if(path.includes('/metadata/')){if(failCatalog)throw new Error('temporary failure');return rows}
    if(path.endsWith('/05c71.json')){if(failDiagram)throw new Error('temporary failure');return geometry('山')}
    if(path.endsWith('/06728.json'))return geometry('木')
    if(path.endsWith('/20bb7.json'))return geometry('𠮷')
    throw new Error('unexpected request')
  }
  const provider=createKanjiReferenceProvider(reader,1)
  check('No assets fetched at construction',calls.length===0)
  check('Supplementary identity uses exact Unicode code point',kanjiCodepoint('𠮷')==='20bb7'&&kanjiCodepoint('山')==='05c71')
  check('Compatibility forms are not folded',kanjiCodepoint('﨑')!==kanjiCodepoint('崎'))
  check('Path traversal and multiple kanji are refused',await rejects(()=>kanjiCodepoint('../山'))&&await rejects(()=>kanjiCodepoint('山川')))
  check('Manifest absence reported as unavailable',(await lookupKanjiMetadata(provider,'山')).kind==='unavailable')
  failManifest=false;failCatalog=true
  check('Catalog failure is retryable',(await lookupKanjiMetadata(provider,'山')).kind==='unavailable')
  failCatalog=false
  const [catalog,concurrent]=await Promise.all([provider.catalog(),provider.catalog()])
  check('Concurrent catalog loads share one request and result',catalog===concurrent&&calls.filter(p=>p.includes('/metadata/')).length===2)
  check('Manifest successful load reused',calls.filter(p=>p==='manifest.json').length===2)
  check('Metadata records loaded independently from diagrams',catalog.size===rows.length&&!calls.some(p=>p.includes('/diagrams/')))
  check('Absent metadata is missing not unavailable',(await lookupKanjiMetadata(provider,'𠮷')).kind==='missing')
  check('Metadata has no effect on user meanings and readings',Object.keys(catalog.get('山')!).sort().join()===['character','grade','radicalNumber','strokeCount'].sort().join())
  check('No unindexed diagram fetch',(await lookupKanjiDiagram(provider,'語')).kind==='missing'&&!calls.some(p=>p.endsWith('/08a9e.json')))
  check('Indexed but unavailable diagram distinguishable',(await lookupKanjiDiagram(provider,'山')).kind==='unavailable')
  failDiagram=false
  const [d1,d2]=await Promise.all([provider.diagram('山'),provider.diagram('山')])
  check('Concurrent diagram reads deduplicate and retry failure',d1===d2&&calls.filter(p=>p.endsWith('/05c71.json')).length===2)
  check('Radical ranges normalized and geometry kept in order',d1?.radicals[0].strokes.join()==='1,2'&&d1.paths[0]==='M1,1 L2,2')
  await provider.diagram('山')
  check('Cached diagram has no duplicate fetch',calls.filter(p=>p.endsWith('/05c71.json')).length===2)
  await provider.diagram('木');await provider.diagram('山')
  check('LRU eviction limits memory',calls.filter(p=>p.endsWith('/05c71.json')).length===3)
  check('Supplementary diagram lookup uses exact character',(await provider.diagram('𠮷'))?.character==='𠮷')
  const sort=(direction:'asc'|'desc')=>['龍','𠮷','語','木','山','鬱','漢','龘'].sort((a,b)=>compareKanjiGrade(a,b,catalog,direction)).join('')
  check('School grade ascending, same grade strokes then non-school',sort('asc')==='山木語漢鬱龍龘𠮷')
  check('School grade descending keeps non-school last',sort('desc')==='鬱漢語山木龍龘𠮷')
  check('Grade labels distinguish secondary and name kanji',gradeLabel(catalog.get('鬱'))==='Secondary school'&&gradeLabel(catalog.get('龍'))==='Name kanji'&&gradeLabel(undefined)==='Not specified')
  check('Classical radical mapped by Kangxi index',classicalRadicalSymbol(1)==='⼀'&&classicalRadicalSymbol(214)==='⿕'&&await rejects(()=>classicalRadicalSymbol(215)))
  check('Reject unsupported manifest schema',await rejects(()=>parseReferenceManifest({...manifest,schemaVersion:3})))
  check('Reject unsafe source hash',await rejects(()=>parseReferenceManifest({...manifest,metadata:{...manifest.metadata,sha256:'../a'}})))
  check('Reject diagram index count mismatch',await rejects(()=>parseReferenceManifest({...manifest,diagramCharacters:['山']})))
  check('Reject duplicate diagram character',await rejects(()=>parseReferenceManifest({...manifest,diagramCharacters:['山','山','木']})))
  check('Reject duplicate metadata characters',await rejects(()=>parseMetadataCatalog([rows[0],rows[0]],2)))
  check('Reject impossible grades and classical radical values',await rejects(()=>parseMetadataCatalog([{...rows[0],grade:7}],1))&&await rejects(()=>parseMetadataCatalog([{...rows[0],radicalNumber:0}],1)))
  check('Reject diagram character mismatch',await rejects(()=>parseKanjiDiagram(geometry('木'),'山')))
  check('Reject HTML/URL paths and out-of-range radical strokes',await rejects(()=>parseKanjiDiagram({...geometry('山'),paths:['M1,1<script>']},'山'))&&await rejects(()=>parseKanjiDiagram({...geometry('山'),radicals:[{element:'山',classification:'general',strokes:[3]}]},'山')))
  check('Reject non-finite coordinates or empty geometry',await rejects(()=>parseKanjiDiagram({...geometry('山'),viewBox:[0,0,Infinity,109]},'山'))&&await rejects(()=>parseKanjiDiagram({...geometry('山'),paths:[]},'山')))
  check('Reject invalid cache capacity',await rejects(()=>createKanjiReferenceProvider(reader,0)))
  check('Source version path independent for metadata and diagrams',calls.includes('v1/metadata/'+hashes.metadata+'.json')&&calls.includes('v1/diagrams/'+hashes.diagrams+'/05c71.json'))
  const unlabelled=parseKanjiDiagram({...geometry('山'),radicals:[{element:null,classification:'general',strokes:[1]}]},'山')
  check('Unlabelled radical keeps source stroke mapping',unlabelled.radicals[0].element===null&&unlabelled.radicals[0].strokes[0]===1)
  check('Unknown label is explicit, not an empty string',await rejects(()=>parseKanjiDiagram({...geometry('山'),radicals:[{element:'',classification:'general',strokes:[1]}]},'山')))
  const warning={character:'山',groupId:'kvg:05c71-g1',reason:'Missing element'}
  check('Manifest retains recoverable annotations',parseReferenceManifest({...manifest,radicalWarnings:[warning]}).radicalWarnings?.[0].reason===warning.reason)
  check('Reject warning for non-indexed character',await rejects(()=>parseReferenceManifest({...manifest,radicalWarnings:[{...warning,character:'語'}]})))
  check('Old manifest remains readable',parseReferenceManifest(manifest).radicalWarnings?.length===0)
  // Packed fixture spans two shard boundaries and includes a supplementary
  // character. Legacy fixture above continues to test older installations.
  const packedCharacters=[...Array.from({length:256},(_,i)=>String.fromCodePoint(0x4e00+i)),'𠮷']
  const packedManifest={...manifest,diagrams:{...manifest.diagrams,count:packedCharacters.length},diagramCharacters:packedCharacters,
    diagramStorage:{kind:'packed-v1',shardSize:128}}
  const packedCalls:string[]=[]
  let failPack=true
  const packedProvider=createKanjiReferenceProvider(async path=>{
    packedCalls.push(path)
    if(path==='manifest.json')return packedManifest
    if(path.includes('/metadata/'))return rows
    const index=Number(path.split('/').at(-1)?.split('.')[0])
    if(index===0&&failPack)throw new Error('temporary packed error')
    return packedCharacters.slice(index*128,(index+1)*128).map(geometry)
  },1)
  await packedProvider.catalog()
  check('Packed metadata load fetches no diagrams',packedCalls.length===2)
  check('Packed failures are retryable',(await lookupKanjiDiagram(packedProvider,packedCharacters[0])).kind==='unavailable')
  failPack=false
  const [firstPack,lastInPack]=await Promise.all([packedProvider.diagram(packedCharacters[0]),packedProvider.diagram(packedCharacters[127])])
  check('Different characters in a pack share one in-flight request',firstPack?.character===packedCharacters[0]&&lastInPack?.character===packedCharacters[127]&&packedCalls.filter(p=>p.endsWith('/00000.json')).length===2)
  await packedProvider.diagram(packedCharacters[1])
  check('Same pack reused after diagram LRU eviction',packedCalls.filter(p=>p.endsWith('/00000.json')).length===2)
  check('Next shard resolves at 128 boundary',(await packedProvider.diagram(packedCharacters[128]))?.character===packedCharacters[128]&&packedCalls.some(p=>p.endsWith('/00001.json')))
  check('Last partial pack resolves supplementary codepoint',(await packedProvider.diagram('𠮷'))?.character==='𠮷'&&packedCalls.some(p=>p.endsWith('/00002.json')))
  const priorCount=packedCalls.length
  check('Absent packed diagram needs no asset fetch',(await packedProvider.diagram('山'))===null&&packedCalls.length===priorCount)
  check('Packed layout rejects unsupported shard size',await rejects(()=>parseReferenceManifest({...packedManifest,diagramStorage:{kind:'packed-v1',shardSize:0}})))
  check('Packed layout rejects unsorted manifest index',await rejects(()=>parseReferenceManifest({...packedManifest,diagramCharacters:[...packedCharacters].reverse()})))
  const misordered=createKanjiReferenceProvider(async path=>path==='manifest.json'?packedManifest:packedCharacters.slice(0,128).reverse().map(geometry))
  check('Incorrect packed row order is rejected',await rejects(()=>misordered.diagram(packedCharacters[0])))
  const missing=createKanjiReferenceProvider(async path=>path==='manifest.json'?packedManifest:[])
  check('Incomplete pack cannot be cached',await rejects(()=>missing.diagram(packedCharacters[0])))
  // Four-pack bound: fifth distinct shard evicts the least recent pack.
  const many=Array.from({length:640},(_,i)=>String.fromCodePoint(0x4e00+i))
  let firstReads=0
  const manyProvider=createKanjiReferenceProvider(async path=>{
    if(path==='manifest.json')return {...packedManifest,diagramCharacters:many,diagrams:{...manifest.diagrams,count:many.length}}
    const index=Number(path.split('/').at(-1)?.split('.')[0]);if(index===0)firstReads++
    return many.slice(index*128,(index+1)*128).map(geometry)
  },1)
  for(let i=0;i<5;i++)await manyProvider.diagram(many[i*128])
  await manyProvider.diagram(many[0])
  check('Packed cache is bounded to four packs',firstReads===2)
  const component={element:'木',strokes:[1,2],children:[{element:'一',strokes:[1],children:[]}]}
  const v2={...geometry('山'),components:[component],strokeNumbers:[[4,5],[6,7]]}
  check('Version 2 requires explicit frequency, preserves unranked',parseMetadataCatalog([{...rows[0],frequencyRank:null}],1,2).get('山')?.frequencyRank===null&&await rejects(()=>parseMetadataCatalog([rows[0]],1,2)))
  check('Frequency rank validated',parseMetadataCatalog([{...rows[0],frequencyRank:562}],1,2).get('山')?.frequencyRank===562&&await rejects(()=>parseMetadataCatalog([{...rows[0],frequencyRank:0}],1,2)))
  check('Nested hierarchy and stroke positions preserved',parseKanjiDiagram(v2,'山',2).components?.[0].children[0].element==='一'&&parseKanjiDiagram(v2,'山',2).strokeNumbers?.[1][0]===6)
  check('Invalid hierarchy and numbering rejected',await rejects(()=>parseKanjiDiagram({...v2,components:[{...component,strokes:[2]}]},'山',2))&&await rejects(()=>parseKanjiDiagram({...v2,strokeNumbers:[[1,2]]},'山',2)))
  const newCalls:string[]=[]
  const newProvider=createKanjiReferenceProvider(async path=>{newCalls.push(path);return path==='manifest.json'?{...manifest,schemaVersion:2}:path.includes('/metadata/')?rows.map(row=>({...row,frequencyRank:null})):v2})
  await newProvider.catalog();await newProvider.diagram('山')
  check('Version 2 assets use independent version paths',newCalls.some(p=>p.startsWith('v2/metadata/'))&&newCalls.some(p=>p.startsWith('v2/diagrams/')))
  return {passed,failed:failures.length,failures}
}
