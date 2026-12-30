// Validate converted assets with exactly the same parsers the browser uses.
// No external network calls or access to study storage.
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const root=resolve(process.argv[2]??'public/kanji-reference')
const server=await createServer({server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'error'})
try {
  const {createKanjiReferenceProvider}=await server.ssrLoadModule('/src/features/kanji/reference/kanjiReferenceProvider.ts')
  const provider=createKanjiReferenceProvider(async path=>JSON.parse(await readFile(resolve(root,path),'utf8')),1)
  const manifest=await provider.manifest()
  const catalog=await provider.catalog()
  const gradeCounts={}
  let withBoth=0,disagreements=0,radicalDiagrams=0,unlabelledRadicals=0
  let ranked=0,unranked=0,componentDiagrams=0,numberedDiagrams=0
  for(const row of catalog.values()){
    gradeCounts[row.grade??'unspecified']=(gradeCounts[row.grade??'unspecified']??0)+1
    if(typeof row.frequencyRank==='number')ranked++
    if(row.frequencyRank===null)unranked++
  }
  for(const character of manifest.diagramCharacters){
    const diagram=await provider.diagram(character)
    if(!diagram)throw new Error('Missing indexed diagram: '+character)
    const metadata=catalog.get(character)
    if(metadata){withBoth++;if(metadata.strokeCount!==diagram.paths.length)disagreements++}
    if(diagram.components?.length)componentDiagrams++
    if(diagram.strokeNumbers?.length===diagram.paths.length)numberedDiagrams++
    if(diagram.radicals.length)radicalDiagrams++
    unlabelledRadicals+=diagram.radicals.filter(component=>component.element===null).length
  }
  console.log(JSON.stringify({metadataVersion:manifest.metadata.version,diagramVersion:manifest.diagrams.version,
    schemaVersion:manifest.schemaVersion,ranked,unranked,componentDiagrams,numberedDiagrams,metadataRecords:catalog.size,diagrams:manifest.diagrams.count,
    diagramStorage:manifest.diagramStorage?.kind??'individual',
    diagramAssetFiles:manifest.diagramStorage?Math.ceil(manifest.diagrams.count/manifest.diagramStorage.shardSize):manifest.diagrams.count,gradeCounts,withBoth,
    metadataOnly:catalog.size-withBoth,diagramOnly:manifest.diagrams.count-withBoth,
    diagramsWithRadicalComponents:radicalDiagrams,unlabelledRadicalComponents:unlabelledRadicals,
    radicalAnnotationWarnings:manifest.radicalWarnings?.length??0,
    warningExamples:manifest.radicalWarnings?.slice(0,20)??[],strokeCountDisagreements:disagreements},null,2))
  console.log('KANJI REFERENCE ASSETS VERIFIED')
}catch(error){
  if(error?.code==='ENOENT'&&error.path===resolve(root,'manifest.json'))
    console.error('KANJI REFERENCE ASSET CHECK FAILED: No reference manifest. Successfully run scripts/build_kanji_reference.py before verification.')
  else console.error('KANJI REFERENCE ASSET CHECK FAILED:',error)
  process.exitCode=1
}finally{await server.close()}
