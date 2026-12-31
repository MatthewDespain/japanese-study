import { useCallback, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { openIndexedDbRepository } from '../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { createFolderSelectionStore } from '../../../../shared/folders/folderSelectionStore'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import { createKanjiRepository } from '../../storage/kanjiRepository'
import { connectKanjiRepository } from '../../storage/openKanjiRepository'
import { createKanjiReferenceProvider } from '../../reference/kanjiReferenceProvider'
import { seedKanjiFolderFixture } from '../../storage/tests/kanjiRepositoryTests'
import type { KanjiRepositoryRecords } from '../../storage/kanjiRecords'
import { useKanjiLibrary } from '../../library/hooks/useKanjiLibrary'
import KanjiReview from '../components/KanjiReview'
import { reviewMetadataTransitionSettled } from '../../../../shared/study/tests/reviewTestSynchronization'
import { waitForReviewTestDeletion } from '../../../../shared/study/tests/reviewTestCleanup'
import { useKanjiReviewAvailability } from '../hooks/useKanjiReviewAvailability'

const scope={collectionId:'local-user',feature:'kanji'}
const page={kind:'page',filter:{kind:'all'},limit:20} as const
const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))

/** Real browser, real React controller, real IndexedDB. Synthetic fixtures only.
 * Never read the production database or the persisted shared folder selection. */
export async function runKanjiReviewBrowserTests(container:HTMLElement){
  const name='japanese-study-k5c-ui-'+crypto.randomUUID()
  let repo=await openIndexedDbRepository<KanjiRepositoryRecords>({name})
  const opened:{close():void}[]=[]
  const opening:Promise<unknown>[]=[]
  let closing=false
  const calls:string[]=[]
  const provider=createKanjiReferenceProvider(async path=>{
    calls.push(path)
    if(path==='manifest.json')return {schemaVersion:2,metadata:{version:'fixture',sha256:'a'.repeat(64),count:1},diagrams:{version:'fixture',sha256:'b'.repeat(64),count:1},diagramCharacters:['山'],diagramStorage:{kind:'packed-v1',shardSize:128}}
    if(path.includes('/metadata/'))return [{character:'山',grade:1,strokeCount:3,radicalNumber:46,frequencyRank:562}]
    if(path.includes('/diagram-packs/'))return [{character:'山',viewBox:[0,0,109,109],paths:['M10,10 L20,20','M40,20 L40,80','M20,80 L80,80'],radicals:[],components:[{element:'木',strokes:[1,3],children:[{element:'一',strokes:[1],children:[]}]},{element:'二',strokes:[2],children:[]}],strokeNumbers:[[10,10],[40,20],[20,80]]}]
    throw Error('Unexpected reference request '+path)
  })
  const root=createRoot(container)
  const store=createFolderSelectionStore()
  let expanded:string[]=[]
  const expansionStorage={load:()=>expanded,save:(ids:readonly string[])=>{expanded=[...ids]}}
  let heldRead: Promise<void>|null=null
  let releaseRead=()=>{}
  let passed=0
  const failures:string[]=[]
  let cleanup:'deleted'|'failed'='failed'
  function fail(label:string,error:unknown){const message=label+': '+(error instanceof Error?error.message:String(error));failures.push(message);console.error(message,error)}
  function check(label:string,ok:boolean){if(ok)passed++;else{failures.push(label);console.error(label)}}
  async function until(predicate:()=>boolean|Promise<boolean>,label:string){
    for(let i=0;i<400;i++){if(await predicate())return;await delay(25)}
    throw new Error('Timed out: '+label)
  }
  const query=(selector:string)=>container.querySelector<HTMLButtonElement>(selector)
  function click(selector:string){const button=query(selector);if(!button||button.disabled)throw new Error('Control unavailable: '+selector);button.click()}
  function key(value:string,ctrlKey=false){
    window.dispatchEvent(new KeyboardEvent('keydown',{key:value,ctrlKey,bubbles:true,cancelable:true}))
  }
  const revealed=()=>!!query('.study-flashcard-revealed')
  const idle=()=>container.querySelector('.study-window')?.getAttribute('aria-busy')==='false'
  const statusText=()=>container.querySelector('.study-progress-header [role=status]')?.textContent??''
  const metadataSettled=(suspended:boolean)=>{
    const error=container.querySelector('dialog[open] .error-notice, .kanji-review > .error-notice')
    if(error?.textContent)throw new Error('Metadata command failed: '+error.textContent)
    const controls=[...container.querySelectorAll<HTMLButtonElement>('dialog[open] .study-progress-detail-actions button')]
      .map(button=>({label:button.textContent?.trim()??'',disabled:button.disabled})).filter(control=>control.label==='Suspend'||control.label==='Resume')
    return reviewMetadataTransitionSettled({idle:idle(),globalDueCount:container.querySelector('[data-test-count]')?.textContent??null,
      sessionStatus:statusText(),controls},suspended)
  }
  const history=async()=>(await repo.read(scope,'reviewHistory',page)).records
  const usage=async()=>(await repo.read(scope,'dailyUsage',page)).records
  try{
    // Real Kanji connections require the shared-folder version fence. Close
    // the initial v1 schema connection before upgrading the temporary database.
    repo.close()
    repo=await openIndexedDbRepository<KanjiRepositoryRecords>({name,existingOnly:true,fenceSharedFolders:true})
    await seedKanjiFolderFixture(repo)
    const service=createKanjiRepository(repo)
    const at=Date.now()-1000
    await service.commit(await service.prepareCreate('fixture',await service.read(),[{id:'kanji',input:{character:'山',meaning:'Mountain',onyomi:['サン'],kunyomi:['やま'],notes:'Specific note',jlpt:'N5'},folderIds:[]}],at))
    const original=await service.read()
    // Inject a separate connection using the exact same real services; closing
    // the UI never closes the independent verification connection.
    function open(){
      const task=(async()=>{
        if(closing)throw new Error('Test fixture is closing')
        const connection=await openIndexedDbRepository<KanjiRepositoryRecords>({name,existingOnly:true})
        opened.push(connection)
        try{
          if(closing)throw new Error('Test fixture is closing')
          return await connectKanjiRepository(connection,{assert(){if(closing)throw new Error('Test fixture closing')},exclusive:work=>work()})
        }catch(error){connection.close();throw error}
      })()
      opening.push(task)
      return task
    }
    function Fixture(){
      const library=useKanjiLibrary(open)
      const snapshot=library.state.kind==='ready'?library.state.snapshot:undefined
      const nodes=useMemo(()=>snapshot?[...snapshot.nodes]:[],[snapshot])
      const folders=useFolderSelection(nodes,store)
      const {readReviewDay}=library
      const readDay=useCallback<typeof readReviewDay>(async (...args)=>{
        const context=await readReviewDay(...args)
        if(heldRead)await heldRead
        return context
      },[readReviewDay])
      const availability=useKanjiReviewAvailability(snapshot,folders.selectedIds,readDay,library.blocked,library.pending)
      return <div className="kanji-page study-controls">{snapshot?<><h2 data-test-count data-test-availability={availability.kind}>{(availability.kind==='ready'||availability.kind==='refreshing')?availability.pool.eligibleCount:'—'}</h2><KanjiReview snapshot={snapshot} library={library} folders={folders} availability={availability} rowHeight={70} expansionStorage={expansionStorage} referenceProvider={provider}/></>:<p>Loading fixture</p>}</div>
    }
    // Only a synthetic in-memory folder selection store is used.
    root.render(<Fixture/>)
    await until(()=>idle()&&!!query('.study-show-answer')&&statusText().includes('2 eligible cards'),'initial due queue')
    check('Initial eligible count matches two cards',container.querySelector('[data-test-count]')?.textContent==='2'&&statusText().includes('0 reviewed'))
    check('No persisted events before rating',!(await history()).length&&!(await usage()).length)
    const prompt=()=>container.querySelector('.study-card-front')?.textContent??''
    function promptHintLayout() {
      const row=container.querySelector<HTMLElement>('.study-card-front .kanji-study-character-row')
      const on=row?.querySelector<HTMLElement>('.kanji-study-onyomi')
      const center=row?.querySelector<HTMLElement>('.kanji-study-character, .kanji-study-meaning')
      const kun=row?.querySelector<HTMLElement>('.kanji-study-kunyomi')
      return !!row&&!!on&&!!center&&!!kun&&getComputedStyle(row).display==='grid'&&
        getComputedStyle(on).gridColumnStart==='1'&&getComputedStyle(center).gridColumnStart==='2'&&
        getComputedStyle(kun).gridColumnStart==='3'&&[on,center,kun].every(el=>getComputedStyle(el).gridRowStart==='1')
    }
    check('Initial prompt has no readings or reference requests',!prompt().includes('サン')&&!prompt().includes('やま')&&calls.length===0)
    key('Control',true)
    await until(()=>prompt().includes('サン')&&prompt().includes('やま'),'CTRL hint')
    check('CTRL reveals both readings beside prompt without location',!prompt().includes('Custom Content')&&promptHintLayout())
    window.dispatchEvent(new KeyboardEvent('keyup',{key:'Control',bubbles:true}))
    await until(()=>!prompt().includes('サン'),'CTRL release')
    window.dispatchEvent(new KeyboardEvent('keydown',{key:'Shift',shiftKey:true,bubbles:true}))
    await until(()=>prompt().includes('Custom Content'),'Shift location')
    check('SHIFT reveals side readings and location',prompt().includes('サン')&&prompt().includes('やま')&&promptHintLayout())
    window.dispatchEvent(new KeyboardEvent('keyup',{key:'Shift',bubbles:true}))
    key(' ')
    await until(()=>revealed()&&!!query('.study-review-rating-good'),'keyboard reveal')
    check('Space reveals and displays all ratings',container.querySelectorAll('.study-review-rating').length===4)
    check('Answer shows readings but reference assets remain lazy',container.querySelector('.study-card-back')!.textContent!.includes('サン')&&container.querySelector('.study-card-back')!.textContent!.includes('やま')&&calls.length===0)
    click('.study-answer-details-toggle')
    await until(()=>!!container.querySelector('.kanji-stroke-controlled'),'details expand with diagram')
    check('Details expand without flipping',revealed()&&container.textContent!.includes('Specific note')&&container.textContent!.includes('#562')&&calls.some(p=>p.includes('diagram-packs')))
    click('[aria-label="Next stroke"]')
    await until(()=>container.textContent!.includes('Stroke '),'stroke playback step')
    check('Stroke controls remain interactive without rating',revealed()&&container.textContent!.includes('Stroke ')&&!(await history()).length)
    click('[aria-label="Expand 木 components"]')
    await until(()=>!!query('[aria-label="Collapse 木 components"]'),'component expansion')
    check('Component hierarchy expands without leaving active Review',revealed()&&!query('[aria-label="Open 木 in library"]'))

    // Hold the day result after its native read to verify the actual intermediate
    // React state, not just the completed flag transaction.
    const retainedCard=query('.study-flashcard')
    const retainedRating=query('.study-review-rating-good')
    heldRead=new Promise<void>(resolve=>{releaseRead=resolve})
    click('.study-card-action-back [aria-label="Flag flashcard"]')
    await until(()=>container.querySelector('[data-test-availability]')?.getAttribute('data-test-availability')==='refreshing','flag availability refresh')
    check('Flag refresh preserves card, reveal, details and rating DOM',query('.study-flashcard')===retainedCard&&query('.study-review-rating-good')===retainedRating&&revealed()&&!!container.querySelector('.study-answer-details-panel:not([hidden])')&&!container.textContent!.includes('Loading review availability'))
    check('Refresh keeps counts visible while rating remains locked',container.querySelector('[data-test-count]')?.textContent==='2'&&statusText().includes('2 eligible cards')&&retainedRating?.disabled===true)
    releaseRead();heldRead=null
    await until(()=>idle()&&!!query('.study-card-action-back [aria-label="Remove flashcard flag"]'),'confirmed flag')
    const flagged=await service.read()
    check('Flag persists for only one recall direction without review activity',flagged.cards.filter(c=>c.flagged).length===1&&flagged.cards.every(c=>eq(c.scheduling,original.cards.find(prev=>prev.id===c.id)?.scheduling))&&!(await history()).length&&!(await usage()).length)
    click('.study-card-action-back [aria-label="Remove flashcard flag"]')
    await until(()=>idle()&&!!query('.study-card-action-back [aria-label="Flag flashcard"]'),'confirmed unflag')
    const unflagged=await service.read()
    check('Unflag preserves reveal and details and clears persisted flag',revealed()&&!!container.querySelector('.study-answer-details-panel:not([hidden])')&&unflagged.cards.every(c=>!c.flagged&&eq(c.scheduling,original.cards.find(prev=>prev.id===c.id)?.scheduling)))
    click('.study-answer-details-toggle')
    await until(()=>!!container.querySelector('.study-answer-details-panel[hidden]'),'details collapse')
    check('Details collapse without flipping',revealed()&&!container.querySelector('.kanji-reference-details'))
    // Undo must restore the exact persisted state immediately before rating,
    // including a stored flagged:false after the flag/unflag test above.
    // The original new card may have omitted this optional field.
    const beforeRating=await service.read()
    const beforeUsage=await usage()
    const beforeHistory=await history()
    const rateButton=query('.study-review-rating-good')!
    rateButton.click();rateButton.click()
    await until(async()=>idle()&&statusText().includes('1 reviewed')&&statusText().includes('1 eligible cards')&&(await history()).length===1,'confirmed rating')
    const saved=await service.read(),events=await history()
    check('Double click commits just one review',events.length===1&&(await usage())[0].newCards===1)
    const reviewed=events[0].cardId
    check('One direction schedules without touching sibling',saved.cards.find(c=>c.id===reviewed)?.scheduling.reviewCount===1&&eq(saved.cards.find(c=>c.id!==reviewed),beforeRating.cards.find(c=>c.id!==reviewed)))
    const nextConcealed=!revealed()&&container.querySelector('[data-test-count]')?.textContent==='1'
    // The queue has the other recall direction, regardless of initial shuffle.
    key('Control',true)
    await until(()=>prompt().includes('サン')&&prompt().includes('やま'),'second direction hint')
    check('Next prompt concealed, count updated and other recall direction uses side hints',nextConcealed&&promptHintLayout())
    window.dispatchEvent(new KeyboardEvent('keyup',{key:'Control',bubbles:true}))
    await until(()=>!prompt().includes('サン'),'second direction CTRL release')
    key('z',true)
    await until(async()=>idle()&&revealed()&&statusText().includes('0 reviewed')&&(await history()).length===0,'undo confirmed')
    check('Keyboard undo restores card and removes event',eq((await service.read()).cards,beforeRating.cards)&&eq(await history(),beforeHistory)&&eq(await usage(),beforeUsage))
    check('Undo restores two due cards and disables repeat undo',statusText().includes('2 eligible cards')&&query('.study-review-undo button')?.disabled===true)
    // Open the management dialog on the restored card, suspend and resume a
    // recall direction, then close. Use real controller metadata commands.
    click('.study-card-action-back [aria-label="Study progress"]')
    await until(()=>!!query('dialog[open] .study-progress-detail-actions button'),'progress modal')
    check('Study Progress supports management and reset',!!container.querySelector('dialog[open]')&&container.querySelector('dialog[open]')!.textContent!.includes('Reset progress'))
    click('dialog[open] .study-progress-detail-actions button')
    // A snapshot spans several native transactions. Reading it while Suspend
    // is committing can legitimately raise a revision conflict. First wait
    // for the UI's verified snapshot and availability, then verify persistence.
    await until(()=>metadataSettled(true),'suspend committed')
    const suspended=await service.read()
    check('Suspended direction excluded from global due count',suspended.cards.filter(c=>c.suspended).length===1&&container.querySelector('[data-test-count]')?.textContent==='1')
    const resume=[...container.querySelectorAll<HTMLButtonElement>('dialog[open] button')].find(b=>b.textContent?.includes('Resume'))!
    resume.click()
    await until(()=>metadataSettled(false),'resume committed')
    const resumed=await service.read()
    check('Resume returns both directions without review history',resumed.cards.every(c=>!c.suspended)&&(await history()).length===0&&container.querySelector('[data-test-count]')?.textContent==='2')
    click('dialog[open] [aria-label="Close dialog"]')
    await until(()=>!container.querySelector('dialog[open]'),'close progress')
    // Selection changes are immediate; count in the header stays global.
    store.clear()
    await until(()=>container.textContent!.includes('Select folders to review'),'clear selection')
    check('Clear folders hides card but leaves global due count',!query('.study-flashcard')&&container.querySelector('[data-test-count]')?.textContent==='2')
    store.selectAll()
    await until(()=>idle()&&!!query('.study-flashcard'),'restore selection')
    check('Restoring folders restores session without writes',statusText().includes('2 eligible cards')&&!(await history()).length)
    // Complete both encounters. Current exposure can differ after suspension.
    if(!revealed())click('.study-show-answer')
    await until(()=>!!query('.study-review-rating-good'),'first reveal')
    click('.study-review-rating-good')
    await until(()=>idle()&&statusText().includes('1 reviewed')&&statusText().includes('1 eligible cards'),'first completion')
    click('.study-show-answer')
    await until(()=>!!query('.study-review-rating-easy'),'second reveal')
    click('.study-review-rating-easy')
    await until(()=>idle()&&container.textContent!.includes('Review complete!'),'session complete')
    check('Completion persists both recall events',(await history()).length===2&&(await usage())[0].newCards===2)
    check('Completion reports terms, cards and encounters',container.textContent!.includes('Terms reviewed')&&container.textContent!.includes('Flashcards reviewed')&&container.textContent!.includes('Reviews completed'))
    check('Header reports zero eligible and undo remains available',container.querySelector('[data-test-count]')?.textContent==='0'&&query('.study-review-undo button')?.disabled===false)
    // Reopen independently to verify persisted records, not UI projections.
    const reopened=await openIndexedDbRepository<KanjiRepositoryRecords>({name,existingOnly:true})
    opened.push(reopened)
    check('Native reopen retains two scheduled events',(await reopened.read(scope,'reviewHistory',page)).records.length===2&&(await createKanjiRepository(reopened).read()).cards.every(c=>c.scheduling.reviewCount===1))
  }catch(error){
    // Preserve earlier assertion results and the precise interrupted step even
    // if database cleanup independently encounters a problem.
    fail('Interaction stopped after '+passed+' passed checks',error)
  }finally{
    closing=true
    releaseRead();heldRead=null
    try{root.unmount()}catch(error){fail('Unmount failed',error)}
    // The fixture may have been unmounted while its injected opener was
    // awaiting IndexedDB or a snapshot. Wait for all such opens to settle
    // before closing every connection and requesting deletion.
    await Promise.allSettled(opening)
    for(const connection of [...opened,repo]){
      try{connection.close()}catch(error){fail('Connection close failed',error)}
    }
    try{
      await waitForReviewTestDeletion(indexedDB.deleteDatabase(name),name)
      cleanup='deleted'
    }catch(error){fail('Cleanup failed',error)}
  }
  return {passed,failed:failures.length,failures,cleanup}
}
