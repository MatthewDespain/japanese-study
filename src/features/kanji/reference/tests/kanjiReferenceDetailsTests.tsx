import { renderToStaticMarkup } from 'react-dom/server'
import { createKanjiReferenceProvider } from '../kanjiReferenceProvider'
import { parseKanjiDiagram } from '../kanjiReferenceValidation'
import KanjiReferenceDetails, { KanjiReferenceContent } from '../components/KanjiReferenceDetails'
import KanjiStrokeDiagram from '../components/KanjiStrokeDiagram'
import type { KanjiMetadata } from '../kanjiReferenceTypes'

export function runKanjiReferenceDetailsTests(){
  let passed=0;const failures:string[]=[]
  const check=(name:string,ok:boolean)=>{if(ok)passed++;else failures.push(name)}
  const geometry=parseKanjiDiagram({character:'山',viewBox:[0,0,109,109],paths:['M1,1 L2,2','M3,4 L5,6','M7,8 L9,10'],radicals:[{element:'山',classification:'tradit',strokes:[1,3]},{element:null,classification:'general',strokes:[2]}]},'山')
  const metadata:KanjiMetadata={character:'山',grade:1,strokeCount:3,radicalNumber:46}
  const ready={kind:'ready' as const,value:metadata},diagram={kind:'ready' as const,value:geometry}
  const missing={kind:'missing' as const},unavailable={kind:'unavailable' as const,message:'Internal error'}
  const render=(m:Parameters<typeof KanjiReferenceContent>[0]['metadata'],d:Parameters<typeof KanjiReferenceContent>[0]['diagram'],height=70)=>renderToStaticMarkup(<KanjiReferenceContent character="山" notes="**Usage**" metadata={m} diagram={d} retry={()=>{}} rowHeight={height}/>)
  const html=render(ready,diagram)
  const emptyNotes=renderToStaticMarkup(<KanjiReferenceContent character="山" metadata={missing} diagram={missing} retry={()=>{}}/>)
  check('Empty Notes are visible even without reference assets',emptyNotes.includes('<h3>Notes</h3>')&&emptyNotes.includes('>—</p>'))
  check('Notes section uses formatted text alongside reference data',html.includes('<h3>Notes</h3>')&&html.includes('<strong><span class="furigana-text">Usage</span></strong>'))
  check('All three reference sections', ['Stroke order','Kanji information','Radicals'].every(t=>html.includes('>'+t+'<')))
  check('Exact stroke count, grade and classical radical',html.includes('<dd>3</dd>')&&html.includes('Grade 1')&&html.includes('⼭')&&html.includes('(No. 46)'))
  check('Replay button available',html.includes('> Replay</button>'))
  check('SVG geometry uses native ordered path nodes',html.includes('data-stroke="1"')&&html.includes('d="M1,1 L2,2"')&&html.includes('pathLength="1"'))
  check('Stroke ordering starts at zero and advances',html.includes('--stroke-delay:0ms')&&html.includes('--stroke-delay:550ms')&&html.includes('--stroke-delay:1100ms'))
  check('Animation applied only to main stroke diagram',(html.match(/kanji-stroke-animated/g)||[]).length===1)
  check('Radical labels and classification',html.includes('Traditional · 2 strokes')&&html.includes('General · 1 stroke'))
  check('Unlabelled component explicitly shown',html.includes('Unlabelled radical'))
  const highlighted=renderToStaticMarkup(<KanjiStrokeDiagram diagram={geometry} animate={false} highlighted={[1,3]}/>)
  check('Disjoint strokes independently highlighted',/data-stroke="1" data-highlighted="true"/.test(highlighted)&&/data-stroke="3" data-highlighted="true"/.test(highlighted))
  check('Unselected strokes dimmed',/data-stroke="2" data-dimmed="true"/.test(highlighted))
  check('Static radical previews do not animate',!highlighted.includes('kanji-stroke-animated')&&!highlighted.includes('--stroke-delay'))
  check('Accessible diagram description',html.includes('aria-label="山 stroke order, 3 strokes"'))
  check('Both source credits and licenses present',['KANJIDIC2','KanjiVG','CC BY-SA 4.0','CC BY-SA 3.0'].every(t=>html.includes(t)))
  check('Metadata-only renders metadata without SVG',render(ready,missing).includes('Grade 1')&&!render(ready,missing).includes('kanji-stroke-svg'))
  check('Diagram-only displays source stroke count',render(missing,diagram).includes('Diagram strokes: 3')&&render(missing,diagram).includes('No dictionary metadata'))
  check('Sources disagree without overwriting count',render({kind:'ready',value:{...metadata,strokeCount:4}},diagram).includes('source counts differ')&&render({kind:'ready',value:{...metadata,strokeCount:4}},diagram).includes('<dd>4</dd>'))
  check('No references available has independent fallback messages',render(missing,missing).includes('No stroke order diagram')&&render(missing,missing).includes('No dictionary metadata'))
  check('Missing annotation list does not break diagram',render(ready,{kind:'ready',value:{...geometry,radicals:[]}}).includes('No radical annotations'))
  check('Unavailable data can retry without exposing internal errors',render(ready,unavailable).includes('Retry reference data')&&!render(ready,unavailable).includes('Internal error'))
  check('Unavailable metadata does not hide valid diagram',render(unavailable,diagram).includes('kanji-stroke-svg')&&render(unavailable,diagram).includes('Retry reference data'))
  check('Missing records do not falsely show retry for transport failure',!render(missing,missing).includes('Retry reference data'))
  check('Absent grade distinguished from a school grade',render({kind:'ready',value:{...metadata,grade:undefined}},diagram).includes('Not specified'))
  check('Density changes spacing above 40, fonts below 40',render(ready,diagram,40).includes('--kanji-detail-density:0.85;--kanji-detail-font-scale:1')&&render(ready,diagram,20).includes('--kanji-detail-density:0.85;--kanji-detail-font-scale:0.8'))
  let calls=0
  const provider=createKanjiReferenceProvider(async()=>{calls++;throw new Error('Must not fetch in render')})
  const loading=renderToStaticMarkup(<KanjiReferenceDetails character="山" provider={provider}/>)
  check('Initial render shows loading with no synchronous asset requests',calls===0&&loading.includes('Loading reference data')&&!loading.includes('kanji-stroke-svg'))
  return {passed,failed:failures.length,failures}
}
