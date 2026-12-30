import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { createBuiltInFolders } from '../../../../shared/folders/tree'
import { createFolderSelectionStore } from '../../../../shared/folders/folderSelectionStore'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { projectModuleFolders } from '../../../../shared/folders/repository/sharedFolderDomain'
import KanjiLibrary from '../../library/components/KanjiLibrary'
import { useKanjiLibrary } from '../../library/hooks/useKanjiLibrary'
import type { KanjiSnapshot } from '../../library/hooks/useKanjiLibrary'
import { createKanjiReferenceProvider } from '../kanjiReferenceProvider'
import type { KanjiEntry } from '../../types/kanji'
import '../../library/styles/kanjiLibrary.css'

const delay=()=>new Promise<void>(resolve=>window.setTimeout(resolve,30))
async function waitFor(predicate:()=>boolean){
  const deadline=Date.now()+5000
  while(!predicate()){if(Date.now()>deadline)throw new Error('Timed out waiting for UI state');await delay()}
}

/** Real Kanji Library interactions against synthetic reference assets. No
 * collection repository or installed reference files are opened. */
export async function runKanjiReferenceBrowserTests(host:HTMLElement){
  let passed=0;const failures:string[]=[]
  const check=(name:string,condition:boolean)=>{if(condition)passed++;else failures.push(name)}
  const keys=['japanese-study-kanji-library-preferences-v1']
  const saved=keys.map(key=>localStorage.getItem(key))
  keys.forEach(key=>localStorage.removeItem(key))
  const chars=['山','木','語']
  const entries:KanjiEntry[]=chars.map((character,i)=>({id:'fixture-'+i,character,meaning:['Mountain','Tree','Language'][i],onyomi:[],kunyomi:[],createdAt:i+1,updatedAt:i+1}))
  const nodes=createBuiltInFolders()
  const projection=projectModuleFolders('kanji',nodes,entries.map((entry,position)=>({...entry,position})),[],()=>[])
  const snapshot:KanjiSnapshot={...projection,nodes,cards:[],module:'kanji',revision:'fixture',kanjiRevision:'fixture',folderRevision:'fixture',settings:undefined}
  const calls:string[]=[]
  let failPack=true
  let releasePack:()=>void=()=>{}
  let packStarted=false
  const gate=new Promise<void>(resolve=>{releasePack=resolve})
  const provider=createKanjiReferenceProvider(async path=>{
    calls.push(path)
    if(path==='manifest.json')return {schemaVersion:2,metadata:{version:'fixture',sha256:'a'.repeat(64),count:3},diagrams:{version:'fixture',sha256:'b'.repeat(64),count:2},diagramCharacters:chars.slice(0,2),diagramStorage:{kind:'packed-v1',shardSize:128}}
    if(path.includes('/metadata/'))return [{character:'山',grade:1,strokeCount:3,radicalNumber:46,frequencyRank:562},{character:'木',grade:1,strokeCount:4,radicalNumber:75,frequencyRank:null},{character:'語',grade:2,strokeCount:14,radicalNumber:149,frequencyRank:100}]
    if(path.includes('/diagram-packs/')){
      packStarted=true
      await gate
      if(failPack)throw new Error('fixture temporary failure')
      return chars.slice(0,2).map(character=>({character,viewBox:[0,0,109,109],paths:['M10,10 L20,20','M40,20 L40,80','M20,80 L80,80'],radicals:[],components:character==='山'?[{element:'木',part:'1',strokes:[1],children:[{element:'一',strokes:[1],children:[]}]},{element:'木',part:'2',strokes:[3],children:[]},{element:'二',strokes:[2],children:[]}]:[{element:'一',strokes:[1,3],children:[]}],strokeNumbers:[[10,10],[40,20],[20,80]]}))
    }
    throw new Error('Unexpected fixture request '+path)
  })
  const store=createFolderSelectionStore()
  const open=async()=>{throw new Error('Fixture must not open personal storage')}
  function Harness(){
    const controller=useKanjiLibrary(open),folders=useFolderSelection(nodes,store)
    const [height,setHeight]=useState(70)
    return <div className="page study-page kanji-page study-controls"><KanjiLibrary snapshot={snapshot} controller={controller} folders={folders} rowHeight={height} onRowHeightChange={setHeight} referenceProvider={provider}/></div>
  }
  const root=createRoot(host)
  function button(label:string){
    const element=Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(b=>b.getAttribute('aria-label')===label||b.textContent?.trim()===label)
    if(!element)throw new Error('Button not found: '+label)
    return element
  }
  function click(label:string){flushSync(()=>button(label).click())}
  const countPacks=()=>calls.filter(path=>path.includes('/diagram-packs/')).length
  const countCatalog=()=>calls.filter(path=>path.includes('/metadata/')).length
  try {
    flushSync(()=>root.render(<Harness/>))
    await delay()
    check('Collapsed library has no network requests',calls.length===0)
    check('Collapsed library has no diagram elements',!host.querySelector('.kanji-stroke-svg'))
    const help=button('Data sources & licenses')
    help.focus()
    click('Data sources & licenses')
    check('Data source help opens native dialog with both source credits',!!host.querySelector('dialog[open]')&&host.textContent!.includes('KANJIDIC2')&&host.textContent!.includes('KanjiVG'))
    check('Opening help does not fetch reference assets',calls.length===0)
    click('Got it')
    check('Help dismisses and restores trigger focus',!host.querySelector('dialog[open]')&&document.activeElement===help)
    click('Data sources & licenses')
    flushSync(()=>host.querySelector('dialog')!.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})))
    check('Escape dismisses help without reference requests',!host.querySelector('dialog[open]')&&calls.length===0)
    check('All three rows offer expansion',chars.every(character=>button('Expand '+character).getAttribute('aria-expanded')==='false'))
    click('Expand 山')
    await waitFor(()=>packStarted&&host.textContent!.includes('Grade 1'))
    check('Expansion requests only one pack and one catalog',countPacks()===1&&countCatalog()===1)
    check('Metadata appears while geometry is pending',!host.querySelector('.kanji-stroke-svg'))
    const controls=button('Collapse 山').getAttribute('aria-controls')
    check('Expansion controls identify a real details row',!!controls&&!!document.getElementById(controls))
    click('Collapse 山')
    check('Collapse unmounts the detail row',!host.querySelector('.library-expanded-row'))
    releasePack()
    await delay()
    check('Late failed geometry cannot reopen a collapsed row',!host.querySelector('.library-expanded-row'))
    click('Expand 山')
    await waitFor(()=>host.textContent!.includes('Retry reference data'))
    check('Unavailable diagram retains metadata',host.textContent!.includes('Grade 1')&&!host.querySelector('.kanji-stroke-svg'))
    failPack=false
    click('Retry reference data')
    await waitFor(()=>!!host.querySelector('.kanji-stroke-controlled'))
    check('Retry displays diagram without losing metadata',host.textContent!.includes('Grade 1')&&countCatalog()===1)
    check('One main animated drawing with merged and separate component previews',host.querySelectorAll('.kanji-stroke-controlled').length===1&&host.querySelectorAll('.kanji-component-row').length===2&&host.textContent!.includes('2 strokes')&&!host.textContent!.includes('Part 1'))
    click('Replay')
    click('Pause stroke animation')
    click('Next stroke')
    check('Next stroke pauses and advances drawing',host.textContent!.includes('Stroke 1 / 3'))
    click('Previous stroke')
    check('Previous stroke returns to start',host.textContent!.includes('Stroke 0 / 3'))
    click('Stroke animation speed: 1×')
    check('Speed button cycles from normal to half speed',button('Stroke animation speed: 0.5×').textContent==='0.5×'&&host.textContent!.includes('Stroke 0 / 3'))
    click('Stroke animation speed: 0.5×')
    check('Speed button cycles back without restarting',button('Stroke animation speed: 1×').textContent==='1×')
    const grid=host.querySelector('.kanji-reference-grid')!
    const stroke=grid.firstElementChild!,facts=grid.lastElementChild!
    const tree=grid.querySelector('.kanji-component-tree')!
    check('Stroke and facts sections have equal height',Math.abs(stroke.getBoundingClientRect().height-facts.getBoundingClientRect().height)<1)
    check('Components use stable responsive grid columns',getComputedStyle(tree).display==='grid')
    const sibling=tree.children[1].firstElementChild!
    const before=sibling.getBoundingClientRect()
    click('Expand 木 components')
    check('Nested component expands without opening library row',host.querySelectorAll('.kanji-component-row').length===3&&button('Collapse 山').getAttribute('aria-expanded')==='true')
    const after=sibling.getBoundingClientRect()
    check('Expanding a component does not move its sibling horizontally',Math.abs(before.left-after.left)<1&&Math.abs(before.width-after.width)<1)
    click('Open 木 in library')
    await waitFor(()=>button('Collapse 木')&&host.textContent!.includes('Unranked'))
    check('Linked component opens corresponding entry',button('Expand 山').getAttribute('aria-expanded')==='false'&&host.textContent!.includes('Unranked'))
    click('Collapse 木')
    click('Expand 山')
    await waitFor(()=>!!host.querySelector('.kanji-stroke-controlled'))
    click('Collapse 山')
    const prior=countPacks()
    click('Expand 木')
    await waitFor(()=>!!host.querySelector('.kanji-stroke-controlled'))
    check('Second character in same pack uses provider cache',countPacks()===prior&&host.querySelector('.kanji-stroke-controlled')?.getAttribute('aria-label')?.startsWith('木')===true)
    click('Collapse 木')
    click('Expand 語')
    await waitFor(()=>host.textContent!.includes('No stroke order diagram'))
    check('Unindexed diagram uses no fetch and shows metadata',countPacks()===prior&&host.textContent!.includes('Grade 2'))
    click('Collapse 語')
    check('Expansion interactions did not select library rows',!host.querySelector('.library-row-selected'))
    // Sorting by grade reuses the same metadata catalog and never opens a diagram.
    const sort=Array.from(host.querySelectorAll('select')).find(s=>Array.from(s.options).some(o=>o.value==='grade'))
    if(!sort)throw new Error('Grade sort selector not found')
    flushSync(()=>{sort.value='grade';sort.dispatchEvent(new Event('change',{bubbles:true}))})
    await waitFor(()=>!host.textContent!.includes('Loading grade metadata'))
    check('Grade sorting reuses catalog and does not load diagrams',countCatalog()===1&&countPacks()===prior&&!host.querySelector('.kanji-stroke-svg'))
    check('Read-only fixture entries remain intact',host.querySelectorAll('tr[data-entry-id]').length===3)
    const search=host.querySelector<HTMLInputElement>('input[aria-label="Search kanji"]')
    if(!search)throw new Error('Search input not found')
    flushSync(()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(search,'山');search.dispatchEvent(new Event('input',{bubbles:true}))})
    await waitFor(()=>host.querySelectorAll('tr[data-entry-id]').length===1)
    click('Expand 山')
    await waitFor(()=>!!host.querySelector('.kanji-stroke-controlled'))
    click('Open 木 in library')
    await waitFor(()=>host.textContent!.includes('Unranked'))
    check('Hidden linked entry is temporarily revealed while filters remain intact',search.value==='山'&&host.querySelector('tr[data-entry-id]')?.getAttribute('data-entry-id')==='fixture-1'&&!host.textContent!.includes('outside the current filters')&&!host.textContent!.includes('Return to filtered results'))
    click('Collapse 木')
    check('Collapsing linked entry restores filtered rows',host.querySelectorAll('tr[data-entry-id]').length===1&&host.querySelector('tr[data-entry-id]')?.getAttribute('data-entry-id')==='fixture-0'&&search.value==='山')
  }catch(error){failures.push(String(error))}
  finally{
    releasePack()
    flushSync(()=>root.unmount())
    keys.forEach((key,i)=>{const value=saved[i];if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value)})
  }
  return {passed,failed:failures.length,failures}
}
