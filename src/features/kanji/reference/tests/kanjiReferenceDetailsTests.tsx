import DataSourcesDialog from '../../../../shared/reference/DataSourcesDialog'
import { KANJI_DATA_SOURCES } from '../../../../shared/reference/dataSources'
import { renderToStaticMarkup } from 'react-dom/server'
import { createKanjiReferenceProvider } from '../kanjiReferenceProvider'
import { parseKanjiDiagram } from '../kanjiReferenceValidation'
import KanjiReferenceDetails, { KanjiReferenceContent } from '../components/KanjiReferenceDetails'
import KanjiComponentTree from '../components/KanjiComponentTree'
import KanjiStrokeDiagram from '../components/KanjiStrokeDiagram'
import { strokeProgress, STROKE_DURATION_MS, STROKE_GAP_MS, STROKE_CYCLE_MS, nextPlaybackSpeed, NORMAL_PLAYBACK_SPEED, FAST_PLAYBACK_SPEED } from '../kanjiStrokePlayback'
import type { KanjiMetadata } from '../kanjiReferenceTypes'

export function runKanjiReferenceDetailsTests(){
  let passed=0;const failures:string[]=[]
  const check=(name:string,ok:boolean)=>{if(ok)passed++;else failures.push(name)}
  const geometry=parseKanjiDiagram({character:'山',viewBox:[0,0,109,109],paths:['M1,1 L2,2','M3,4 L5,6','M7,8 L9,10'],components:[{element:'木',strokes:[1,3],children:[{element:'一',strokes:[1],children:[]}]},{element:null,strokes:[2],children:[]}],strokeNumbers:[[9,10],[12,13],[15,16]],radicals:[{element:'山',classification:'tradit',strokes:[1,3]},{element:null,classification:'general',strokes:[2]}]},'山')
  const metadata:KanjiMetadata={character:'山',grade:1,strokeCount:3,radicalNumber:46,frequencyRank:562}
  const ready={kind:'ready' as const,value:metadata},diagram={kind:'ready' as const,value:geometry}
  const missing={kind:'missing' as const},unavailable={kind:'unavailable' as const,message:'Internal error'}
  const render=(m:Parameters<typeof KanjiReferenceContent>[0]['metadata'],d:Parameters<typeof KanjiReferenceContent>[0]['diagram'],height=70)=>renderToStaticMarkup(<KanjiReferenceContent character="山" notes="**Usage**" metadata={m} diagram={d} retry={()=>{}} rowHeight={height}/>)
  const html=render(ready,diagram)
  const emptyNotes=renderToStaticMarkup(<KanjiReferenceContent character="山" metadata={missing} diagram={missing} retry={()=>{}}/>)
  check('Empty Notes are visible even without reference assets',emptyNotes.includes('<h3>Notes</h3>')&&emptyNotes.includes('>—</p>'))
  check('Notes section uses formatted text alongside reference data',html.includes('<h3>Notes</h3>')&&html.includes('<strong><span class="furigana-text">Usage</span></strong>'))
  check('All three reference sections', ['Stroke order','Kanji information','Components'].every(t=>html.includes('>'+t+'<')))
  check('Exact stroke count, grade and frequency',html.includes('<dd>3</dd>')&&html.includes('Grade 1')&&html.includes('#562')&&!html.includes('Classical radical'))
  check('Replay button available',html.includes('aria-label="Replay"'))
  check('SVG geometry uses native ordered path nodes',html.includes('data-stroke="1"')&&html.includes('d="M1,1 L2,2"')&&html.includes('pathLength="1"'))
  check('Stroke ordering starts at zero and advances',strokeProgress(0,3)===0&&strokeProgress(STROKE_DURATION_MS,3)===1&&strokeProgress(STROKE_CYCLE_MS,3)===1&&strokeProgress(STROKE_CYCLE_MS+STROKE_DURATION_MS/2,3)===1.5)
  check('Animation applied only to main stroke diagram',(html.match(/kanji-stroke-controlled/g)||[]).length===1)
  check('Radical labels and classification',html.includes('2 strokes')&&html.includes('1 stroke')&&html.includes('Expand 木 components'))
  check('Unlabelled component illustration remains without placeholder text',!html.includes('Unlabelled component')&&html.includes('1 stroke')&&html.includes('data-highlighted="true"'))
  const highlighted=renderToStaticMarkup(<KanjiStrokeDiagram diagram={geometry} animate={false} highlighted={[1,3]}/>)
  check('Disjoint strokes independently highlighted',/data-stroke="1" data-highlighted="true"/.test(highlighted)&&/data-stroke="3" data-highlighted="true"/.test(highlighted))
  check('Unselected strokes dimmed',/data-stroke="2" data-dimmed="true"/.test(highlighted))
  check('Static radical previews do not animate',!highlighted.includes('kanji-stroke-animated')&&!highlighted.includes('--stroke-delay'))
  check('Accessible diagram description',html.includes('aria-label="山 stroke order, 3 strokes"'))
  check('Expanded entry no longer duplicates attribution',['KANJIDIC2','KanjiVG','CC BY-SA 4.0','CC BY-SA 3.0'].every(t=>!html.includes(t)))
  const credits=renderToStaticMarkup(<DataSourcesDialog sources={KANJI_DATA_SOURCES} onClose={()=>{}}/>)
  check('Shared help dialog provides both credits, names and licenses', ['Data Sources &amp; Licenses','KANJIDIC2','KanjiVG','James William Breen','Ulrich Apel','CC BY-SA 4.0','CC BY-SA 3.0','Got it','role="dialog"','aria-labelledby'].every(t=>credits.includes(t)))
  check('Source, license and adaptation links are preserved',KANJI_DATA_SOURCES.every(s=>credits.includes(s.url)&&credits.includes(s.licenseUrl)&&credits.includes(s.adaptation))&&credits.includes('https://www.edrdg.org/edrdg/licence.html')&&credits.includes('/kanji-reference/ATTRIBUTION.md'))
  check('Metadata-only renders metadata without SVG',render(ready,missing).includes('Grade 1')&&!render(ready,missing).includes('kanji-stroke-svg'))
  check('Diagram-only displays source stroke count',render(missing,diagram).includes('Diagram strokes: 3')&&render(missing,diagram).includes('No dictionary metadata'))
  check('Sources disagree without overwriting count',render({kind:'ready',value:{...metadata,strokeCount:4}},diagram).includes('source counts differ')&&render({kind:'ready',value:{...metadata,strokeCount:4}},diagram).includes('<dd>4</dd>'))
  check('No references available has independent fallback messages',render(missing,missing).includes('No stroke order diagram')&&render(missing,missing).includes('No dictionary metadata'))
  check('Missing annotation list does not break diagram',render(ready,{kind:'ready',value:{...geometry,components:[]}}).includes('No smaller components'))
  check('Unavailable data can retry without exposing internal errors',render(ready,unavailable).includes('Retry reference data')&&!render(ready,unavailable).includes('Internal error'))
  check('Unavailable metadata does not hide valid diagram',render(unavailable,diagram).includes('kanji-stroke-svg')&&render(unavailable,diagram).includes('Retry reference data'))
  check('Missing records do not falsely show retry for transport failure',!render(missing,missing).includes('Retry reference data'))
  check('Absent grade distinguished from a school grade',render({kind:'ready',value:{...metadata,grade:undefined}},diagram).includes('Not specified'))
  check('Text size changes spacing and fonts throughout range',render(ready,diagram,40).includes('--kanji-detail-density:0.8;--kanji-detail-font-scale:0.8')&&render(ready,diagram,20).includes('--kanji-detail-density:0.6;--kanji-detail-font-scale:0.6'))
  let calls=0
  const provider=createKanjiReferenceProvider(async()=>{calls++;throw new Error('Must not fetch in render')})
  const loading=renderToStaticMarkup(<KanjiReferenceDetails character="山" provider={provider}/>)
  check('Initial render shows loading with no synchronous asset requests',calls===0&&loading.includes('Loading reference data')&&!loading.includes('kanji-stroke-svg'))
  check('Stroke numbers and playback controls',html.includes('data-stroke-number="1"')&&html.includes('Previous stroke')&&html.includes('Next stroke')&&html.includes('Stroke animation speed'))
  check('Unranked frequency explicitly displayed',render({kind:'ready',value:{...metadata,frequencyRank:null}},diagram).includes('Unranked'))
  check('Old reference version requests rebuilding',render({kind:'ready',value:{...metadata,frequencyRank:undefined}},{kind:'ready',value:{...geometry,components:undefined}}).includes('Rebuild reference assets'))
  const splitHtml=renderToStaticMarkup(<KanjiComponentTree diagram={{...geometry,components:[{element:'木',part:'1',strokes:[1],children:[{element:'一',strokes:[1],children:[]}]},{element:'木',part:'2',strokes:[3],children:[]}]}} navigation={{canNavigate:c=>c==='木',navigate:()=>{}}}/>)
  check('Merged component shows one linked expandable row without technical part labels',(splitHtml.match(/kanji-component-row/g)||[]).length===1&&splitHtml.includes('2 strokes')&&!splitHtml.includes('Part 1')&&splitHtml.includes('Open 木 in library')&&splitHtml.includes('Expand 木 components'))
  const correctedHtml=renderToStaticMarkup(<KanjiComponentTree diagram={{...geometry,character:'毎',components:[{element:null,strokes:[1,2],children:[]}]}} navigation={{canNavigate:c=>c==='𠂉',navigate:()=>{}}}/>)
  check('Reviewed correction rendered as a navigable label',correctedHtml.includes('𠂉')&&correctedHtml.includes('Open 𠂉 in library'))
  check('Playback controls are grouped into two rows with a single cycle button',(html.match(/kanji-stroke-control-row/g)||[]).length===2&&html.includes('Stroke animation speed: 1×')&&!html.includes('<select'))
  check('Normal stroke timing is 40% slower, with proportionally longer gaps',STROKE_DURATION_MS===750&&STROKE_GAP_MS===167&&strokeProgress(450,3)===0.6)
  check('Playback speeds cycle between 1x and 2x',NORMAL_PLAYBACK_SPEED===1&&FAST_PLAYBACK_SPEED===2&&nextPlaybackSpeed(1)===2&&nextPlaybackSpeed(2)===1)
  return {passed,failed:failures.length,failures}
}
