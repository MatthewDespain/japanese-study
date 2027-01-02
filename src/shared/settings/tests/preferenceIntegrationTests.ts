import { STUDY_MODULES } from '../domain/settingsTypes'
import { createDefaultSettings } from '../defaults/settingsDefaults'
import { canonicalJson } from '../../storage/repository/indexeddb/requestDigest'
import { RepositoryError } from '../../storage/repository/contracts'
import { createUserDocumentPorts } from '../repository/userDocumentPorts'
import { memoryStore } from './settingsPersistenceTests'
import type { SettingsRepository } from '../repository/settingsRepository'
import { collectLegacyPreferences, applyPreference, emptyViewLayers, readPreference, FOLDER_PANE_KEY, EXPANSION_KEY, LEGACY_EXPANSION_KEY, SELECTION_KEY } from '../integration/preferenceMapping'
import { migratePreferences } from '../integration/preferenceMigration'
import { createPreferenceRuntime } from '../integration/preferenceRuntime'
import { createFolderSelectionStore, selectedFolderIds } from '../../folders/folderSelectionStore'
import type { FolderNode } from '../../folders/types'

export const PREFERENCE_CONTRACT_ASSERTIONS=44
const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const key=(module:string,suffix:string)=>'japanese-study-'+module+'-'+suffix+'-v1'
export function syntheticStorage(entries:Record<string,string>={}){
  const values=new Map(Object.entries(entries))
  return {getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v)},removeItem:(k:string)=>{values.delete(k)},snapshot:()=>Object.fromEntries(values)}
}
function fixture(){
  return {local:syntheticStorage({
    [FOLDER_PANE_KEY]:JSON.stringify({width:348,flaggedOnly:true}),
    [LEGACY_EXPANSION_KEY]:JSON.stringify(['main','custom-a','custom-a']),
    [key('vocabulary','library-preferences')]:JSON.stringify({query:'父',categories:['1-dan Verb','5-dan Verb','Counter','Verb'],sort:{field:'meaning',direction:'asc'}}),
    [key('grammar','library-preferences')]:JSON.stringify({query:'test',categories:['N2','N5','bad'],sort:{field:'nextReview',direction:'desc'}}),
    [key('kanji','library-preferences')]:JSON.stringify({query:'父',categories:['N3','unspecified'],sort:{field:'grade',direction:'asc'}}),
    [key('vocabulary','library-row-height')]:'52',
    [key('grammar','library-row-height')]:'77',
    [key('kanji','library-row-height')]:'bad',
    [key('vocabulary','library-page-size')]:'75',
    [key('grammar','library-page-size')]:'null',
    [key('vocabulary','practice-settings')]:JSON.stringify({format:'typed',directions:['english-recall'],alwaysShowReading:true}),
    [key('grammar','practice-settings')]:JSON.stringify({format:'mcq',directions:['japanese-recall','english-recall']}),
    [key('kanji','practice-settings')]:JSON.stringify({format:'flashcards',directions:['japanese-recall']}),
    [key('vocabulary','active-tab')]:'practice',
    [key('grammar','active-tab')]:'review',
    [key('kanji','active-tab')]:'library',
    'japanese-study-vocab-v1':'never touch study data',
  }),session:syntheticStorage({
    [key('vocabulary','library-pagination')]:JSON.stringify({page:3,pageSize:30}),
    [key('grammar','library-pagination')]:JSON.stringify({page:2,pageSize:90}),
    [key('kanji','library-pagination')]:JSON.stringify({page:4,pageSize:100}),
    [key('vocabulary','library-scroll')]:'321',
    [key('grammar','library-scroll')]:'432',
    [key('kanji','library-scroll')]:'543',
  })}
}

export async function verifyPreferenceIntegration(repo:SettingsRepository,userId:string){
  const failures:string[]=[]
  let passed=0
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else failures.push(label)}
  const {local,session}=fixture(),before=local.snapshot(),sessionBefore=session.snapshot()
  const user=createDefaultSettings()
  const migrated=collectLegacyPreferences(local,session)
  check('Folder width and flagged state use separate layers',migrated.device.appearance.folderWidth===348&&migrated.session.folders.flaggedOnly===true)
  check('Expansion v1 preserves root expansion and removes retired main',eq(migrated.session.folders.expandedIds,['root:usf','root:custom','custom-a']))
  check('Vocabulary POS aliases migrated without retired generic labels',eq(migrated.session.library.vocabulary.categories,['る-Verb','う-Verb','Counter']))
  check('Grammar JLPT categories validated',eq(migrated.session.library.grammar.categories,['N5','N2']))
  check('Kanji grade sorting and level filters preserved',migrated.session.library.kanji.sort?.field==='grade'&&eq(migrated.session.library.kanji.categories,['N3','unspecified']))
  check('Search queries independent',migrated.session.library.vocabulary.query==='父'&&migrated.session.library.grammar.query==='test')
  check('Slider values normalized consistently',migrated.device.library.vocabulary.textSize===52&&migrated.device.library.grammar.textSize===78&&migrated.device.library.kanji.textSize===60)
  check('Persistent page size wins over old session value',migrated.device.library.vocabulary.pageSize===75)
  check('Invalid/missing persistent page size uses previous session value',migrated.device.library.grammar.pageSize===90&&migrated.device.library.kanji.pageSize===100)
  check('Current page and scroll preserved separately',migrated.session.library.vocabulary.page===3&&migrated.session.library.kanji.scroll===543)
  check('Tabs preserved across all modules',migrated.session.library.vocabulary.activeTab==='practice'&&migrated.session.library.grammar.activeTab==='review'&&migrated.session.library.kanji.activeTab==='library')
  check('Typed answer retains saved non-typed recall preference',migrated.session.practice.vocabulary.format==='typed'&&migrated.session.practice.vocabulary.recall==='english')
  check('Mixed recall and reading setting preserved',migrated.session.practice.grammar.recall==='mixed'&&migrated.session.practice.vocabulary.alwaysShowReading===true)
  local.setItem(EXPANSION_KEY,'[]')
  check('Explicit collapsed folders win over legacy expansion',eq(collectLegacyPreferences(local,session).session.folders.expandedIds,[]))
  local.removeItem(EXPANSION_KEY)
  const initial=await migratePreferences(repo,userId,local,session)
  check('Migration persists both layers',eq(initial,migrated))
  check('Legacy sources retained unmodified',eq(before,local.snapshot())&&eq(sessionBefore,session.snapshot()))
  const revision=(await repo.read(userId,'device')).revision
  local.setItem(FOLDER_PANE_KEY,JSON.stringify({width:500,flaggedOnly:false}))
  check('Migration is idempotent and does not reread changed legacy values',eq(await migratePreferences(repo,userId,local,session),initial)&&(await repo.read(userId,'device')).revision===revision)
  check('UI compatibility reader returns original preference shapes',JSON.parse(readPreference(initial,user,key('grammar','practice-settings'))!).directions.length===2&&readPreference(initial,user,key('grammar','active-tab'))==='review')
  const journal=syntheticStorage()
  const a=createPreferenceRuntime(repo,userId,user,initial,journal)
  a.setItem(key('vocabulary','library-row-height'),'70')
  a.setItem(key('vocabulary','library-row-height'),'72')
  a.setItem(key('vocabulary','library-page-size'),'40')
  a.setItem(key('grammar','active-tab'),'library')
  a.setItem(SELECTION_KEY,JSON.stringify({selection:[],navigatedFolder:null}))
  check('Optimistic reads retain last slider value',a.getItem(key('vocabulary','library-row-height'))==='72')
  check('Pending writes journaled before async flush',Object.keys(journal.snapshot()).length===1)
  await a.flush()
  check('Latest slider and page size persisted atomically per layer',(await repo.read(userId,'device')).document?.value.library.vocabulary.textSize===72&&(await repo.read(userId,'device')).document?.value.library.vocabulary.pageSize===40)
  check('Session page change and none selection persisted',(await repo.read(userId,'session')).document?.value.library.grammar.activeTab==='library'&&eq((await repo.read(userId,'session')).document?.value.folders.selectedIds,[]))
  check('Journal removed after confirmed writes',Object.keys(journal.snapshot()).length===0)
  const after=await migratePreferences(repo,userId,local,session)
  const b=createPreferenceRuntime(repo,userId,user,after,syntheticStorage())
  check('Rehydrated runtime returns saved values',b.getItem(key('vocabulary','library-row-height'))==='72'&&JSON.parse(b.getItem(SELECTION_KEY)!).selection.length===0)
  a.setItem(key('vocabulary','library-scroll'),'100')
  b.setItem(key('kanji','library-scroll'),'200')
  await Promise.all([a.flush(),b.flush()])
  const concurrent=(await repo.read(userId,'session')).document!.value
  check('Concurrent different controls merge without lost changes',concurrent.library.vocabulary.scroll===100&&concurrent.library.kanji.scroll===200)
  const noOpRevision=(await repo.read(userId,'session')).revision
  b.setItem(key('kanji','library-scroll'),'200')
  await b.flush()
  check('Unchanged controls do not amplify writes',(await repo.read(userId,'session')).revision===noOpRevision)
  // Simulate closing the page immediately after the event, before the debounce.
  const pendingJournal=syntheticStorage()
  const c=createPreferenceRuntime(repo,userId,user,await migratePreferences(repo,userId),pendingJournal)
  c.setItem(key('grammar','library-page-size'),'125')
  const recovery=createPreferenceRuntime(repo,userId,user,await migratePreferences(repo,userId),pendingJournal)
  await recovery.flush()
  check('Reload recovers an unsent pending change',(await repo.read(userId,'device')).document?.value.library.grammar.pageSize===125)
  await c.flush()
  // A lost response after a real commit must replay its exact request, not
  // generate a new write that could clobber more recent state.
  let lose=true
  const uncertain:SettingsRepository={read:repo.read.bind(repo),commit:async request=>{
    const receipt=await repo.commit(request)
    if(lose){lose=false;throw new RepositoryError('unknown-outcome','Simulated lost response')}
    return receipt
  }}
  const uncertainJournal=syntheticStorage()
  const lost=createPreferenceRuntime(uncertain,userId,user,await migratePreferences(repo,userId),uncertainJournal)
  lost.setItem(key('kanji','library-page-size'),'150')
  await lost.flush()
  check('Unknown outcome retains exact pending request and reports failure',!!lost.getError()&&Object.keys(uncertainJournal.snapshot()).length===1)
  const lostRevision=(await repo.read(userId,'device')).revision
  const recovered=createPreferenceRuntime(repo,userId,user,await migratePreferences(repo,userId),uncertainJournal)
  await recovered.flush()
  check('Exact operation replay resolves without new revision',(await repo.read(userId,'device')).revision===lostRevision&&recovered.getError()===null&&Object.keys(uncertainJournal.snapshot()).length===0)
  const quota:SettingsRepository={read:repo.read.bind(repo),commit:async()=>{throw new RepositoryError('quota','Simulated quota')}}
  const retryJournal=syntheticStorage()
  const failed=createPreferenceRuntime(quota,userId,user,await migratePreferences(repo,userId),retryJournal)
  failed.setItem(key('kanji','active-tab'),'review')
  await failed.flush()
  check('Failed persistence retains live value and pending journal',failed.getItem(key('kanji','active-tab'))==='review'&&!!failed.getError()&&Object.keys(retryJournal.snapshot()).length===1)
  const retry=createPreferenceRuntime(repo,userId,user,await migratePreferences(repo,userId),retryJournal)
  await retry.flush()
  check('Failed pending write can be recovered',(await repo.read(userId,'session')).document?.value.library.kanji.activeTab==='review')
  const updated=applyPreference(initial,SELECTION_KEY,JSON.stringify({selection:null,navigatedFolder:'deleted'}))
  check('Select-all differs from clear',updated.session.folders.selectedIds===null&&migrated.session.folders.selectedIds===undefined)
  const folderStore=createFolderSelectionStore({load:()=>({selection:['valid','deleted','valid'],navigatedFolder:'deleted'}),save:()=>{}})
  folderStore.hydrate()
  const nodes:FolderNode[]=[{id:'valid',name:'Valid',type:'custom',parentId:null}]
  check('Selection hydration deduplicates and excludes nonexistent IDs at use',eq(selectedFolderIds(nodes,folderStore.getSnapshot()),['valid']))
  let savedSelection:unknown
  const persistedStore=createFolderSelectionStore({load:()=>({selection:[]}),save:snapshot=>{savedSelection=snapshot}})
  persistedStore.hydrate();persistedStore.selectAll()
  check('Selection store preserves explicit clear/all transitions',eq(savedSelection,{selection:null,navigatedFolder:null}))
  check('User defaults and goals untouched by UI migration',eq(user,createDefaultSettings())&&(await repo.read(userId,'user')).document===null)
  check('Study data keys untouched',local.getItem('japanese-study-vocab-v1')==='never touch study data')
  check('Legacy raw keys are never used as authoritative after migration',(await migratePreferences(repo,userId,local,session)).device.appearance.folderWidth===348)
  // A user who tested the retired S3C settings may have both opt-outs
  // and altered defaults. Neither may override or purge the remembered view.
  const legacyUser=createDefaultSettings()
  legacyUser.libraryMemory={sortingAndFilters:false,scrollPosition:false,entriesPerPage:false,folders:false,activeTab:false,textSize:false}
  for(const module of STUDY_MODULES){
    legacyUser.library[module].sort={field:'meaning',direction:'asc'}
    legacyUser.library[module].textSize=24
    legacyUser.library[module].pageSize=7
  }
  await repo.commit({userId,layer:'user',expectedRevision:null,operationId:'retired-general-settings',document:{version:1,userId,value:legacyUser}})
  const savedUser=await repo.read(userId,'user')
  const storedView=await migratePreferences(repo,userId)
  const storedRevisions=[(await repo.read(userId,'device')).revision,(await repo.read(userId,'session')).revision]
  const always=createPreferenceRuntime(repo,userId,legacyUser,storedView,syntheticStorage())
  await always.flush()
  check('Retired opt-outs do not purge saved library views',eq(always.snapshot(),storedView)&&eq(storedRevisions,[(await repo.read(userId,'device')).revision,(await repo.read(userId,'session')).revision]))
  const empty=createPreferenceRuntime(repo,userId,legacyUser,emptyViewLayers())
  check('Retired defaults cannot change a fresh library view',STUDY_MODULES.every(module=>empty.getItem(key(module,'library-row-height'))==='60'&&empty.getItem(key(module,'library-page-size'))==='50'&&eq(JSON.parse(empty.getItem(key(module,'library-preferences'))!).sort,{field:'createdAt',direction:'desc'})))
  for(const [i,module] of STUDY_MODULES.entries()){
    always.setItem(key(module,'library-row-height'),String(62+i*2))
    always.setItem(key(module,'library-page-size'),String(21+i))
    always.setItem(key(module,'library-scroll'),String(100+i))
    always.setItem(key(module,'library-pagination'),JSON.stringify({page:2+i,pageSize:21+i}))
    always.setItem(key(module,'active-tab'),i===1?'review':'practice')
    always.setItem(key(module,'library-preferences'),JSON.stringify({query:'search'+i,categories:[module==='vocabulary'?'Noun':'N3'],sort:{field:'meaning',direction:'asc'}}))
  }
  always.setItem(SELECTION_KEY,JSON.stringify({selection:['custom-a'],navigatedFolder:'custom-a'}))
  always.setItem(EXPANSION_KEY,JSON.stringify(['root:usf','root:custom','custom-a']))
  always.setItem(FOLDER_PANE_KEY,JSON.stringify({width:348,flaggedOnly:true}))
  await always.flush()
  const restored=createPreferenceRuntime(repo,userId,legacyUser,await migratePreferences(repo,userId),syntheticStorage())
  check('Every module remembers text size and page size despite legacy opt-outs',STUDY_MODULES.every((module,i)=>restored.getItem(key(module,'library-row-height'))===String(62+i*2)&&restored.getItem(key(module,'library-page-size'))===String(21+i)))
  check('Every module remembers sort, search and category filters',STUDY_MODULES.every((module,i)=>eq(JSON.parse(restored.getItem(key(module,'library-preferences'))!),{query:'search'+i,categories:[module==='vocabulary'?'Noun':'N3'],sort:{field:'meaning',direction:'asc'}})))
  check('Every module remembers tab, scroll and pagination',STUDY_MODULES.every((module,i)=>restored.getItem(key(module,'active-tab'))===(i===1?'review':'practice')&&restored.getItem(key(module,'library-scroll'))===String(100+i)&&JSON.parse(restored.getItem(key(module,'library-pagination'))!).page===2+i))
  check('Shared folders and Flagged only remain remembered',eq(JSON.parse(restored.getItem(SELECTION_KEY)!),{selection:['custom-a'],navigatedFolder:'custom-a'})&&eq(JSON.parse(restored.getItem(EXPANSION_KEY)!),['root:usf','root:custom','custom-a'])&&JSON.parse(restored.getItem(FOLDER_PANE_KEY)!).flaggedOnly)
  check('Retired user document is preserved for backup compatibility',eq(await repo.read(userId,'user'),savedUser))
  return {passed,failed:failures.length,failures}
}

export async function runPreferenceIntegrationTests(){
  const memory=memoryStore(),repo=createUserDocumentPorts(memory.store,'user-a').settings
  const result=await verifyPreferenceIntegration(repo,'user-a')
  let passed=result.passed
  const failures=result.failures
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else failures.push(label)}
  const other=createUserDocumentPorts(memory.store,'user-b').settings
  const {local,session}=fixture()
  const stored=collectLegacyPreferences(local,session)
  await other.commit({userId:'user-b',layer:'device',expectedRevision:null,operationId:'seed',document:{version:1,userId:'user-b',value:{...stored.device,appearance:{...stored.device.appearance,folderWidth:400}}}})
  const partial=await migratePreferences(other,'user-b',local,session)
  check('Partial migration retains existing layer and only fills missing layer',partial.device.appearance.folderWidth===400&&eq(partial.session,stored.session))
  const untouched=await migratePreferences(repo,'user-a')
  check('Separate user migration does not overwrite first user',untouched.device.appearance.folderWidth===348)
  const corrupt=syntheticStorage({'japanese-study-pending-preferences-v1:user-a':JSON.stringify({version:1,userId:'other',queue:{}})})
  const runtime=createPreferenceRuntime(repo,'user-a',createDefaultSettings(),untouched,corrupt)
  await runtime.flush()
  check('Foreign pending journal is not replayed',!!runtime.getError()&&eq(await migratePreferences(repo,'user-a'),untouched))
  return {passed,failed:failures.length,failures}
}
