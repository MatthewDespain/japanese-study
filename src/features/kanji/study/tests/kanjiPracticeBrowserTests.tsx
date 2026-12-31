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
  const fullEntries:KanjiEntryRecord[]=[...entries,
    {id:'water',position:2,createdAt:3,updatedAt:3,character:'水',meaning:'Water',onyomi:['スイ'],kunyomi:[]},
    {id:'fire',position:3,createdAt:4,updatedAt:4,character:'火',meaning:'Fire',onyomi:[],kunyomi:[]},
  ]
  const fullProjection=projectModuleFolders('kanji',nodes,fullEntries,[],()=>[])
  function Harness({full=false}:{full?:boolean}) {
    const [cards,setCards]=useState(()=>full?fullEntries.flatMap((e,i)=>KANJI_RECALL_DIRECTIONS.map((d,j)=>createKanjiCard(e.id,d,1,i*2+j))):initialCards)
    const folders=useFolderSelection(nodes,selection)
    return <div className="page study-page kanji-page study-controls"><KanjiPractice snapshot={{...base,...(full?fullProjection:{}),cards}} folders={folders} rowHeight={60} referenceProvider={provider} library={{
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
  function meaningHintFlanks(selector:string) {
    const row=host.querySelector<HTMLElement>(selector+' .kanji-study-meaning-row')
    const on=row?.querySelector<HTMLElement>('.kanji-study-onyomi')
    const meaning=row?.querySelector<HTMLElement>('.kanji-study-meaning')
    const kun=row?.querySelector<HTMLElement>('.kanji-study-kunyomi')
    return !!row&&!!on&&!!meaning&&!!kun&&getComputedStyle(row).display==='grid'&&
      getComputedStyle(row).gridTemplateColumns.split(' ').length===3&&
      getComputedStyle(on).gridColumnStart==='1'&&getComputedStyle(meaning).gridColumnStart==='2'&&
      getComputedStyle(kun).gridColumnStart==='3'&&[on,meaning,kun].every(el=>getComputedStyle(el).gridRowStart==='1')
  }
  const flipped=()=>!!host.querySelector('.study-flashcard-revealed')
  const keyEvent=(name:string,options:KeyboardEventInit={},target:EventTarget=window,type='keydown')=>{
    const event=new KeyboardEvent(type,{key:name,bubbles:true,cancelable:true,...options})
    flushSync(()=>target.dispatchEvent(event))
    return event
  }
  const directions=(value:string)=>flushSync(()=>{const select=find<HTMLSelectElement>('.study-settings-grid select');select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}))})
  const format=(value:string)=>flushSync(()=>{const select=host.querySelectorAll<HTMLSelectElement>('.study-settings-grid select')[1];select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}))})
  const options=()=>Array.from(host.querySelectorAll<HTMLButtonElement>('.study-mcq-option'))
  const nav=(previous:boolean)=>flushSync(()=>{const buttons=host.querySelectorAll<HTMLButtonElement>('.study-step-button');buttons[previous?0:1].click()})
  try {
    flushSync(()=>root.render(<Harness/>))
    check('Initial Japanese prompt is meaning only',text().includes('Mountain')&&!text().includes('山')&&!text().includes('サン'))
    check('No initial reference loads',calls.length===0)
    keyEvent('Control',{ctrlKey:true})
    check('CTRL reveals readings but not target character/path',text().includes('サン')&&text().includes('やま')&&!text().includes('山')&&!text().includes('Custom Content')&&meaningHintFlanks('.study-card-front'))
    keyEvent('Control',{},window,'keyup')
    check('CTRL release hides hint',!text().includes('サン'))
    keyEvent('Shift',{shiftKey:true})
    check('SHIFT reveals readings and folder location',text().includes('やま')&&text().includes('Custom Content')&&meaningHintFlanks('.study-card-front'))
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
    check('Finish shows shared completion with MCQ switch',host.textContent!.includes('Practice complete!')&&host.textContent!.includes('Restart with MCQ')&&!host.querySelector('.kanji-reference-details'))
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
    flushSync(()=>selection.selectAll())
    format('mcq')
    check('Small collection presents ungraded fallback flashcard',!!host.querySelector('.study-mcq-fallback')&&options().length===0)
    keyEvent(' ')
    check('Fallback Space reveals details and does not score an answer',!!host.querySelector('.study-answer-details-toggle')&&host.querySelector('.study-mcq-score')?.textContent?.includes('0 correct / 0 answered')===true)
    format('flashcards')
    flushSync(()=>root.render(<Harness key="full" full/>))
    format('mcq')
    const prompt=()=>find<HTMLElement>('.study-mcq-prompt').textContent??''
    check('Four-choice Japanese recall from full fixture',options().length===4&&prompt().includes('Mountain')&&!prompt().includes('山'))
    check('Readings hidden initially in options',options().every(b=>!b.querySelector('.kanji-study-reading-group')))
    keyEvent('Control',{ctrlKey:true})
    check('CTRL reveals readings in Japanese options',options().every(b=>!!b.querySelector('.kanji-study-reading-group'))&&prompt().includes('サン')&&meaningHintFlanks('.study-mcq-prompt'))
    const optionFor=(character:string)=>options().find(b=>b.querySelector('.kanji-study-character')?.textContent===character)
    const dashes=(button:Element|undefined)=>Array.from(button?.querySelectorAll('.kanji-study-reading-text')??[]).filter(el=>el.textContent==='—').length
    check('MCQ hint shows two missing-reading labels for bare option',optionFor('火')?.querySelectorAll('.kanji-study-reading-label').length===2&&dashes(optionFor('火'))===2)
    check('MCQ hint shows recorded reading and missing counterpart',optionFor('水')?.textContent?.includes('スイ')===true&&dashes(optionFor('水'))===1)

    keyEvent('Control',{},window,'keyup')
    check('CTRL release hides all option readings',options().every(b=>!b.querySelector('.kanji-study-reading-group')))
    const labels=options().map(b=>b.querySelector('.kanji-study-character')?.textContent)
    const wrong=options().findIndex(b=>b.textContent?.includes('木'))
    keyEvent(String(wrong+1))
    check('Number shortcut submits and highlights wrong and correct choices',!!host.querySelector('.study-mcq-incorrect')&&!!host.querySelector('.study-mcq-correct')&&options().every(b=>b.disabled))
    check('Japanese MCQ reveals only correct answer readings automatically',!!optionFor('山')?.querySelector('.kanji-study-reading-group')&&options().filter(b=>b!==optionFor('山')).every(b=>!b.querySelector('.kanji-study-reading-group')))
    keyEvent('Control',{ctrlKey:true})
    keyEvent('Control',{},window,'keyup')
    check('Correct answer still shows readings after releasing hint key',optionFor('山')?.textContent?.includes('やま')===true)

    check('Answered question has details and centered score',!!host.querySelector('.study-answer-details-toggle')&&host.querySelector('.study-navigation-center .study-mcq-score')?.textContent?.includes('0 correct / 1 answered')===true)
    click('.study-answer-details-toggle')
    check('MCQ details mount original reference panel',!!host.querySelector('.kanji-reference-details'))
    nav(false)
    check('Next collapses details',!host.querySelector('.kanji-reference-details')&&prompt().includes('Tree'))
    nav(true)
    check('Previous restores answer and choice ordering',!!host.querySelector('.study-mcq-incorrect')&&options().map(b=>b.querySelector('.kanji-study-character')?.textContent).join(',')===labels.join(','))
    format('flashcards')
    format('mcq')
    check('Format switch preserves response and active entry',!!host.querySelector('.study-mcq-incorrect')&&prompt().includes('Mountain'))
    directions('english-recall')
    check('English recall presents character and English choices',prompt().includes('山')&&options().some(b=>b.textContent?.includes('Mountain')))
    check('Unanswered English MCQ hides readings without hint',!prompt().includes('やま'))
    flushSync(()=>options().find(b=>b.textContent?.includes('Mountain'))!.click())
    check('Answered English MCQ reveals readings on Japanese prompt',prompt().includes('サン')&&prompt().includes('やま'))

    directions('japanese-recall')
    check('Recall direction restores prior Japanese response',!!host.querySelector('.study-mcq-incorrect')&&prompt().includes('Mountain'))
    nav(false);nav(false)
    flushSync(()=>optionFor('水')!.click())
    check('Correct choice with missing kunyomi shows label and em dash automatically',optionFor('水')?.querySelectorAll('.kanji-study-reading-label').length===2&&dashes(optionFor('水'))===1)
    nav(false)
    flushSync(()=>optionFor('火')!.click())
    check('Correct choice with both missing readings shows two em dashes',dashes(optionFor('火'))===2)
    nav(false)
    check('Completion shows incorrect, unanswered, retry and switch',['Incorrect','Unanswered','Retry','Restart with flashcards','Go back'].every(t=>host.textContent!.includes(t)))
    click('.study-completion-back button')
    check('Go back returns to final answered question with reading placeholders',options().length===4&&options().every(b=>b.disabled)&&dashes(optionFor('火'))===2)
    nav(false)
    const retry=Array.from(host.querySelectorAll<HTMLButtonElement>('.study-completion-actions button')).find(b=>b.textContent?.includes('Retry'))
    if(!retry)throw Error('Retry button missing')
    flushSync(()=>retry.click())
    check('Retry starts only the missed card with cleared answer',prompt().includes('Mountain')&&options().every(b=>!b.disabled)&&host.querySelector('.study-progress-header')?.textContent?.includes('1 of 1 cards')===true)
    check('MCQ and fallback do not write scheduling data',writes===1)
    format('flashcards')
    directions('english-recall')
    format('typed')
    const input=()=>find<HTMLInputElement>('.study-typed-input-row input')
    const answerIn=()=>find<HTMLSelectElement>('.study-settings-grid select')
    const type=(value:string)=>flushSync(()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input(),value)
      input().dispatchEvent(new Event('input',{bubbles:true}))
    })
    const score=()=>host.querySelector('.study-mcq-score')?.textContent??''
    check('Typed restricts English preference to Japanese recall and preserves active entry',answerIn().disabled&&answerIn().value==='japanese-recall'&&text().includes('Mountain')&&!text().includes('山'))
    check('Typed autofocuses input and has no manual reveal',document.activeElement===input()&&!host.querySelector('.study-show-answer')&&!flipped())
    check('Empty response cannot be graded',find<HTMLButtonElement>('.study-typed-check').disabled)
    keyEvent('Control',{ctrlKey:true},input())
    check('CTRL shows readings without target kanji',text().includes('サン')&&text().includes('やま')&&!text().includes('山')&&meaningHintFlanks('.study-card-front'))
    keyEvent('Control',{},input(),'keyup')
    keyEvent('Shift',{shiftKey:true},input())
    check('SHIFT shows readings and path',text().includes('やま')&&text().includes('Custom Content')&&meaningHintFlanks('.study-card-front'))
    keyEvent('Shift',{},input(),'keyup')
    type('山')
    keyEvent('Enter',{isComposing:true},input())
    check('IME confirmation does not submit',!flipped()&&score().includes('0 correct / 0 answered'))
    keyEvent('Enter',{},input())
    check('Exact answer submits, flips and locks correct response',flipped()&&input().readOnly&&input().classList.contains('study-typed-correct')&&score().includes('1 correct / 1 answered'))
    check('Kanji answer face displays readings and stored character',find<HTMLElement>('.study-card-back').textContent!.includes('山')&&find<HTMLElement>('.study-card-back').textContent!.includes('やま'))
    check('Answered details remain collapsed until requested',!!host.querySelector('.study-answer-details-toggle')&&!host.querySelector('.kanji-reference-details'))
    click('.study-answer-details-toggle')
    check('Typed details reuse original reference panel',!!host.querySelector('.kanji-reference-details'))
    keyEvent('Enter')
    check('Next advances and collapses details',text().includes('Tree')&&!flipped()&&input().value===''&&!host.querySelector('.kanji-reference-details'))
    type('き')
    click('.study-typed-check')
    check('Kana reading is graded incorrect with exact kanji revealed',input().classList.contains('study-typed-incorrect')&&find<HTMLElement>('.study-card-back').textContent!.includes('木')&&score().includes('1 correct / 2 answered'))
    nav(true)
    check('Previous preserves exact response and result',input().value==='山'&&input().readOnly&&input().classList.contains('study-typed-correct'))
    nav(false)
    check('Next preserves incorrect response',input().value==='き'&&input().classList.contains('study-typed-incorrect'))
    format('mcq')
    check('Switch back restores saved English recall on same entry',answerIn().value==='english-recall'&&!answerIn().disabled&&prompt().includes('木'))
    format('typed')
    check('Return to typed restores Japanese response and score',input().value==='き'&&input().classList.contains('study-typed-incorrect')&&score().includes('1 correct / 2 answered'))
    nav(false)
    type('水')
    nav(false)
    nav(false)
    check('Completion reports correct, incorrect and unanswered with retry', ['Correct','Incorrect','Unanswered','Retry 1 incorrect','Restart with flashcards'].every(t=>host.textContent!.includes(t)))
    click('.study-completion-back button')
    nav(true)
    check('Go back preserves unsubmitted draft',input().value==='水'&&!input().readOnly)
    nav(false)
    nav(false)
    const typedRetry=Array.from(host.querySelectorAll<HTMLButtonElement>('.study-completion-actions button')).find(b=>b.textContent?.includes('Retry'))
    if(!typedRetry)throw Error('Typed retry button missing')
    flushSync(()=>typedRetry.click())
    check('Typed retry clears answers and selects only missed kanji',text().includes('Tree')&&input().value===''&&host.querySelector('.study-progress-header')?.textContent?.includes('1 of 1 cards')===true)
    type('木')
    click('.study-typed-check')
    nav(false)
    check('Correct retry completes with cleared score',host.textContent!.includes('Retry 1 complete!')&&host.textContent!.includes('All cards in this retry round answered correctly!'))
    check('Typed practice has no implicit repository writes',writes===1)


  }catch(error){failures.push(String(error))}
  finally{
    flushSync(()=>root.unmount())
    if(saved===null)localStorage.removeItem(key);else localStorage.setItem(key,saved)
  }
  return {passed,failed:failures.length,failures}
}
