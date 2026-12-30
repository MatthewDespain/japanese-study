import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { createBuiltInFolders } from '../../../../shared/folders/tree'
import { createFolderSelectionStore } from '../../../../shared/folders/folderSelectionStore'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { projectModuleFolders } from '../../../../shared/folders/repository/sharedFolderDomain'
import { createKanjiCard, KANJI_RECALL_DIRECTIONS } from '../../storage/kanjiRecords'
import type { KanjiEntryRecord } from '../../storage/kanjiRecords'
import type { KanjiSnapshot } from '../../library/hooks/useKanjiLibrary'
import { createKanjiReferenceProvider } from '../../reference/kanjiReferenceProvider'
import KanjiPractice from '../components/KanjiPractice'
import { KANJI_PRACTICE_PREFERENCES_KEY } from '../adapters/kanjiStudyPreferences'

const delay=()=>new Promise<void>(resolve=>window.setTimeout(resolve,30))
async function waitFor(predicate:()=>boolean) {
  const deadline=Date.now()+5000
  while(!predicate()) { if(Date.now()>deadline)throw Error('Timed out waiting for UI');await delay() }
}

/** Synthetic snapshot and reference assets; no personal repository opened.
 * Actual React DOM interactions, including modifier keys and reference playback. */
export async function runKanjiPracticeBrowserTests(host:HTMLElement) {
  let passed=0;const failures:string[]=[]
  const check=(name:string,condition:boolean)=>{if(condition)passed++;else failures.push(name)}
  const key=KANJI_PRACTICE_PREFERENCES_KEY
  const saved=localStorage.getItem(key)
  localStorage.removeItem(key)
  const entries:KanjiEntryRecord[]=[
    {id:'mountain',position:0,createdAt:1,updatedAt:1,character:'山',meaning:'Mountain',onyomi:['サン'],kunyomi:['やま'],notes:'Mountain fixture note',jlpt:'N5'},
    {id:'tree',position:1,createdAt:2,updatedAt:2,character:'木',meaning:'Tree',onyomi:['モク','ボク'],kunyomi:['き','こ']},
  ]
  const nodes=createBuiltInFolders()
  const projection=projectModuleFolders('kanji',nodes,entries,[],()=>[])
  const initialCards=entries.flatMap((e,i)=>KANJI_RECALL_DIRECTIONS.map((d,j)=>createKanjiCard(e.id,d,1,i*2+j)))
  const base:KanjiSnapshot={...projection,nodes,cards:initialCards,module:'kanji',revision:'fixture',kanjiRevision:'fixture',folderRevision:'fixture',settings:undefined}
  const calls:string[]=[]
  const provider=createKanjiReferenceProvider(async path=>{
    calls.push(path)
    if(path==='manifest.json')return {schemaVersion:2,metadata:{version:'fixture',sha256:'a'.repeat(64),count:2},diagrams:{version:'fixture',sha256:'b'.repeat(64),count:1},diagramCharacters:['山'],diagramStorage:{kind:'packed-v1',shardSize:128}}
    if(path.includes('/metadata/'))return [{character:'山',grade:1,strokeCount:3,radicalNumber:46,frequencyRank:562},{character:'木',grade:1,strokeCount:4,radicalNumber:75,frequencyRank:null}]
    if(path.includes('/diagram-packs/'))return [{character:'山',viewBox:[0,0,109,109],paths:['M10,10 L20,20','M40,20 L40,80','M20,80 L80,80'],radicals:[],components:[{element:'木',strokes:[1,3],children:[{element:'一',strokes:[1],children:[]}]},{element:'二',strokes:[2],children:[]}],strokeNumbers:[[10,10],[40,20],[20,80]]}]
    throw Error('Unexpected fixture request '+path)
  })
  const selection=createFolderSelectionStore()
  let writes=0
  function Harness() {
    const [cards,setCards]=useState(initialCards)
    const folders=useFolderSelection(nodes,selection)
    return <div className="page study-page kanji-page study-controls"><KanjiPractice snapshot={{...base,cards}} folders={folders} rowHeight={60} referenceProvider={provider} library={{
      pending:false,blocked:false,
      edit:async()=>{writes++},
      resetReviewProgress:async()=>{writes++},
      setReviewMetadata:async(_revision,id,field,value)=>{writes++;setCards(old=>old.map(c=>c.id===id?{...c,[field]:value}:c))},
    }}/></div>
  }
  const root=createRoot(host)
  function find<T extends Element>(selector:string):T {
    const el=host.querySelector<T>(selector)
    if(!el)throw Error('Missing '+selector)
    return el
  }
  const click=(selector:string)=>flushSync(()=>find<HTMLElement>(selector).click())
  const text=()=>find<HTMLElement>('.study-card-front').textContent??''
  const flipped=()=>!!host.querySelector('.study-flashcard-revealed')
  const keyEvent=(name:string,options:KeyboardEventInit={},target:EventTarget=window,type='keydown')=>{
    const event=new KeyboardEvent(type,{key:name,bubbles:true,cancelable:true,...options})
    flushSync(()=>target.dispatchEvent(event))
    return event
  }
  const directions=(value:string)=>flushSync(()=>{const select=find<HTMLSelectElement>('.study-settings-grid select');select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}))})
  const nav=(previous:boolean)=>flushSync(()=>{const buttons=host.querySelectorAll<HTMLButtonElement>('.study-step-button');buttons[previous?0:1].click()})
  try {
    flushSync(()=>root.render(<Harness/>))
    check('Initial Japanese prompt is meaning only',text().includes('Mountain')&&!text().includes('山')&&!text().includes('サン'))
    check('No initial reference loads',calls.length===0)
    keyEvent('Control',{ctrlKey:true})
    check('CTRL reveals readings but not target character/path',text().includes('サン')&&text().includes('やま')&&!text().includes('山')&&!text().includes('Custom Content'))
    keyEvent('Control',{},window,'keyup')
    check('CTRL release hides hint',!text().includes('サン'))
    keyEvent('Shift',{shiftKey:true})
    check('SHIFT reveals readings and folder location',text().includes('やま')&&text().includes('Custom Content'))
    keyEvent('Shift',{},window,'keyup')
    keyEvent(' ')
    check('Space reveals with disclosure but no request',flipped()&&!!host.querySelector('.study-answer-details-toggle')&&calls.length===0)
    click('.study-answer-details-toggle')
    await waitFor(()=>!!host.querySelector('.kanji-stroke-controlled'))
    check('Disclosure loads reference and notes without flipping',flipped()&&calls.some(p=>p.includes('diagram-packs'))&&host.textContent!.includes('Mountain fixture note')&&host.textContent!.includes('#562'))
    check('Stroke controls and numbering present',!!host.querySelector('[aria-label="Next stroke"]')&&!!host.querySelector('[aria-label="Replay"]')&&!!host.querySelector('.kanji-stroke-controlled'))
    click('[aria-label="Next stroke"]')
    check('Stroke step preserves revealed face',flipped()&&host.textContent!.includes('Stroke '))
    const stroke=find<HTMLButtonElement>('[aria-label="Replay"]')
    stroke.focus()
    check('Keyboard Space belongs to focused playback control',!keyEvent(' ',{},stroke).defaultPrevented&&flipped())
    click('[aria-label="Expand 木 components"]')
    check('Component hierarchy expands without navigating away',!!host.querySelector('[aria-label="Collapse 木 components"]')&&!host.querySelector('[aria-label="Open 木 in library"]')&&flipped())
    click('.study-answer-details-toggle')
    check('Closing panel unmounts reference',!host.querySelector('.kanji-reference-details')&&flipped())
    click('.study-show-answer')
    check('Concealing removes details toggle',!flipped()&&!host.querySelector('.study-answer-details-toggle'))
    directions('english-recall')
    check('English recall shows same entry with readings hidden',text().includes('山')&&!text().includes('サン')&&!text().includes('やま')&&!text().includes('Mountain'))
    keyEvent('Control',{ctrlKey:true})
    check('English recall CTRL shows readings only',text().includes('サン')&&text().includes('やま')&&!text().includes('Custom Content'))
    const row=find<HTMLElement>('.study-card-front .kanji-study-character-row')
    const on=row.querySelector<HTMLElement>('.kanji-study-onyomi')
    const character=row.querySelector<HTMLElement>('.kanji-study-character')
    const kun=row.querySelector<HTMLElement>('.kanji-study-kunyomi')
    const style=getComputedStyle(row)
    check('Readings use one three-column row with Kanji centered',style.display==='grid'&&style.gridTemplateColumns.split(' ').length===3&&!!on&&!!character&&!!kun&&getComputedStyle(on).gridColumnStart==='1'&&getComputedStyle(character).gridColumnStart==='2'&&getComputedStyle(kun).gridColumnStart==='3')
    keyEvent('Control',{},window,'keyup')
    check('English recall CTRL release hides readings',!text().includes('サン')&&!text().includes('やま'))
    keyEvent('Shift',{shiftKey:true})
    check('English recall SHIFT shows readings and path',text().includes('サン')&&text().includes('やま')&&text().includes('Custom Content'))
    keyEvent('Shift',{},window,'keyup')
    check('English recall SHIFT release hides both',!text().includes('サン')&&!text().includes('やま')&&!text().includes('Custom Content'))
    directions('mixed')
    check('Mixed has four cards',host.querySelector('.study-progress-header')?.textContent?.includes('of 4 cards')===true)
    directions('japanese-recall')
    check('Japanese direction preserves active entry',text().includes('Mountain'))
    nav(false)
    check('Next shows Tree with collapsed details',text().includes('Tree')&&!flipped()&&!host.querySelector('.kanji-reference-details'))
    check('Missing JLPT displays an em dash on both faces',host.querySelector('.study-card-front .kanji-study-jlpt-empty')?.textContent==='—'&&host.querySelector('.study-card-back .kanji-study-jlpt-empty')?.textContent==='—')
    click('.study-show-answer')
    click('.study-answer-details-toggle')
    await waitFor(()=>host.textContent!.includes('No stroke order diagram is available'))
    check('Missing diagram and Notes do not prevent study',flipped()&&host.textContent!.includes('Unranked')&&host.textContent!.includes('Notes'))
    nav(false)
    check('Finish shows shared completion and no MCQ switch',host.textContent!.includes('Practice complete!')&&!host.textContent!.includes('Restart with MCQ')&&!host.querySelector('.kanji-reference-details'))
    click('.study-completion-back button')
    check('Go back returns to final card with Previous animation',text().includes('Tree')&&!!host.querySelector('.study-enter-previous')&&!host.querySelector('.kanji-reference-details'))
    check('Entire Practice session does not write',writes===0)
    click('.study-header-actions button:first-child')
    check('Restart restores first card',text().includes('Mountain')&&!flipped())
    click('.study-shuffle-button')
    check('Shuffle changes active card',text().includes('Tree'))
    click('.study-shuffle-button')
    check('Shuffle remains repeatable',text().includes('Mountain'))
    click('.study-card-action-face:not([inert]) [aria-label="Flag flashcard"]')
    await waitFor(()=>!!host.querySelector('.study-card-action-face:not([inert]) [aria-label="Remove flashcard flag"]'))
    check('Flag explicitly writes once without navigation',writes===1&&text().includes('Mountain'))
    click('.study-card-action-face:not([inert]) [aria-label="Study progress"]')
    check('Study Progress has both recall directions and management', ['Japanese recall','English recall','Suspend','Reset progress'].every(t=>host.textContent!.includes(t)))
    const close=Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(b=>b.textContent?.trim()==='Close')
    if(!close)throw Error('Progress close button missing')
    flushSync(()=>close.click())
    click('.study-expand-button')
    check('Fullscreen is app-local',!!host.querySelector('.study-expanded')&&!document.fullscreenElement)
    keyEvent('Escape')
    check('Escape exits app-local fullscreen',!host.querySelector('.study-expanded'))
    flushSync(()=>selection.clear())
    check('Empty folder selection clears cards and reference',host.textContent!.includes('No cards available')&&!host.querySelector('.study-flashcard'))
  }catch(error){failures.push(String(error))}
  finally{
    flushSync(()=>root.unmount())
    if(saved===null)localStorage.removeItem(key);else localStorage.setItem(key,saved)
  }
  return {passed,failed:failures.length,failures}
}
