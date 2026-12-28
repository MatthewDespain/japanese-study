import type { GrammarEntry, GrammarInput } from '../types/grammar'
import { validateGrammarInput } from '../domain/grammarValidation'
import { normalizeGrammarName } from '../domain/grammarIdentity'
import { RepositoryError, REPOSITORY_STORES } from '../../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository, MultiScopeRepositoryCommit, RepositoryMutation, RepositoryRevision, RepositoryScope, RepositoryStore } from '../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../shared/storage/repository/indexeddb/requestDigest'
import { allocateStablePositions, orderByPosition } from '../../../shared/storage/repository/stableOrder'
import { membershipRecordId, validateMultiScopeCommit } from '../../../shared/storage/repository/validation'
import { readRepositoryPages } from '../../../shared/storage/repository/readPages'
import { createSharedFolderRepository } from '../../../shared/folders/repository/sharedFolderRepository'
import { allowsExplicitMembership } from '../../../shared/folders/repository/sharedFolderDomain'
import { readSharedFolderAuthority } from '../../../shared/folders/repository/sharedFolderAuthority'
import type { FolderNode } from '../../../shared/folders/types'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../shared/folders/types'
import { encodeReviewHistory } from '../../../shared/storage/repository/indexeddb/reviewCodec'
import { createGrammarReviewDay } from '../study/review/grammarReview'
import { localReviewDay } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import { createGrammarCard, GRAMMAR_RECALL_DIRECTIONS, GRAMMAR_SETTINGS, validateStoredGrammarCards, validateStoredGrammarEntry, validateStoredGrammarSettings } from './grammarRecords'
import type { GrammarCardRecord, GrammarEntryRecord, GrammarRepositoryRecords, GrammarSettingsRecord } from './grammarRecords'

type Records=GrammarRepositoryRecords
type Repo=MultiScopeStudyRepository<Records>
type Mutation=RepositoryMutation<Records>
type Plan=MultiScopeRepositoryCommit<Records>
export interface GrammarRevision {
  grammarRevision:RepositoryRevision
  folderRevision:string
}
export interface GrammarCreateInput {
  id:string
  input:GrammarInput
  folderIds:readonly string[]
}
export type GrammarEditInput = GrammarCreateInput
const invalid=(message:string):never=>{throw new RepositoryError('invalid-request',message)}
const corrupt=(message:string):never=>{throw new RepositoryError('corrupt',message)}
const validId=(v:unknown):v is string=>typeof v==='string'&&!!v.trim()&&v===v.trim()
const validTime=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&Number.isFinite(new Date(v).getTime())
const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const pin=(expected:GrammarRevision):GrammarRevision=>({grammarRevision:expected.grammarRevision,folderRevision:expected.folderRevision})

function changes<K extends 'entries'|'cards'|'folderMemberships'>(store:K,before:readonly Records[K][],desired:readonly Records[K][]):Mutation[] {
  const positions=allocateStablePositions(before,desired.map(r=>r.id))
  const old=new Map(before.map(r=>[r.id,r]))
  const mutations:Mutation[]=[]
  desired.forEach((row,i)=>{
    const record={...row,position:positions[i]}
    const previous=old.get(row.id)
    if(!previous||(previous!==row||previous.position!==positions[i])&&!eq(previous,record))mutations.push({store,kind:previous?'replace':'insert',record} as Mutation)
    old.delete(row.id)
  })
  for(const id of old.keys())mutations.push({store,kind:'delete',id})
  return mutations
}

/** Grammar-only command preparation. A plan is a trusted serializable intent,
 * not an API for arbitrary client mutations. Preserve and retry the identical
 * plan on unknown outcome; on conflict reload and re-prepare.
 * No data is created by importing or reading this service. */
export function createGrammarRepository(repo:Repo,collectionId='local-user') {
  const scope:RepositoryScope={collectionId,feature:'grammar'}
  const folders=createSharedFolderRepository(repo,collectionId,()=>[])
  async function all<K extends RepositoryStore>(store:K,revision:RepositoryRevision):Promise<Records[K][]> {
    if(revision===null) {
      const page=await repo.read(scope,store,{kind:'page',filter:{kind:'all'},limit:1},null)
      if(page.records.length||page.nextCursor!==null)corrupt('Uninitialized Grammar contains '+store)
      return []
    }
    const rows:Records[K][]=[]
    for await(const page of readRepositoryPages(repo,scope,store,{kind:'all'},revision)) rows.push(...page)
    return rows
  }
  async function read() {
    const authority=await readSharedFolderAuthority(repo,collectionId)
    if(!authority)throw new RepositoryError('unavailable','Activate shared folder storage before using Grammar.')
    const module=await folders.readModule('grammar')
    if(module.folderRevision!==authority.revision)throw new RepositoryError('conflict','Shared hierarchy changed. Reload Grammar.')
    const grammarRevision=module.revision
    const cards=orderByPosition(await all('cards',grammarRevision))
    const settings=await all('settings',grammarRevision)
    if(grammarRevision===null) {
      // Ensure a never-initialized scope contains no orphaned study records.
      for(const store of REPOSITORY_STORES) if(!['entries','folderMemberships','folders','cards','settings'].includes(store))await all(store,grammarRevision)
    } else if(settings.length!==1)corrupt('Missing or duplicate Grammar settings.')
    const names=new Set<string>()
    for(const entry of module.entries) {
      validateStoredGrammarEntry(entry)
      const key=normalizeGrammarName(entry.grammar)
      if(names.has(key))corrupt('Duplicate stored Grammar name.')
      names.add(key)
    }
    validateStoredGrammarCards(module.entries,cards)
    if(settings[0])validateStoredGrammarSettings(settings[0])
    // Source of truth is one pinned revision pair, including folder authority.
    await repo.read(scope,'settings',{kind:'keys',ids:[]},grammarRevision)
    await repo.read({collectionId,feature:'folders'},'settings',{kind:'keys',ids:[]},authority.revision)
    return {...module,cards,settings:settings[0] as GrammarSettingsRecord|undefined,grammarRevision,folderRevision:authority.revision}
  }
  type Snapshot=Awaited<ReturnType<typeof read>>
  async function current(expected:GrammarRevision) {
    const snapshot=await read()
    if(snapshot.grammarRevision!==expected.grammarRevision||snapshot.folderRevision!==expected.folderRevision)throw new RepositoryError('conflict','Grammar or shared folders changed. Reload before editing.')
    return snapshot
  }
  /** Fetch only the current local calendar day's counter and settings, pinned
   * to the already verified snapshot. Never hydrate historical events. */
  async function readReviewDay(expected:GrammarRevision, now:number) {
    const revision=pin(expected)
    if(!validTime(now))invalid('Invalid review timestamp.')
    const day=localReviewDay(now)
    const authority=await readSharedFolderAuthority(repo,collectionId)
    if(!authority||authority.revision!==revision.folderRevision)throw new RepositoryError('conflict','Shared hierarchy changed. Reload Grammar.')
    const [settings,usage]=await Promise.all([
      repo.read(scope,'settings',{kind:'keys',ids:['study']},revision.grammarRevision),
      repo.read(scope,'dailyUsage',{kind:'keys',ids:[day]},revision.grammarRevision),
    ])
    if(revision.grammarRevision===null?(settings.records.length!==0||usage.records.length!==0):settings.records.length!==1)corrupt('Invalid Grammar review settings or usage.')
    if(usage.records.length>1)corrupt('Duplicate Grammar daily usage.')
    if(settings.records[0])validateStoredGrammarSettings(settings.records[0])
    await repo.read({collectionId,feature:'folders'},'settings',{kind:'keys',ids:[]},revision.folderRevision)
    await repo.read(scope,'settings',{kind:'keys',ids:[]},revision.grammarRevision)
    return createGrammarReviewDay(now,usage.records[0]??null,settings.records[0])
  }
  function operation(operationId:string,now?:number) {
    if(!validId(operationId)||(now!==undefined&&!validTime(now)))invalid('Invalid operation ID or timestamp.')
  }
  function plan(snapshot:Snapshot,operationId:string,mutations:Mutation[]):Plan|null {
    if(!mutations.length)return null
    if(snapshot.grammarRevision===null)mutations.push({store:'settings',kind:'insert',record:{...GRAMMAR_SETTINGS}})
    return {collectionId,operationId:'grammar:'+operationId,participants:[
      {feature:'grammar',expectedRevision:snapshot.grammarRevision,mutations},
      {feature:'folders',expectedRevision:snapshot.folderRevision,mutations:[]}
    ]}
  }
  function destinations(nodes:ReadonlyMap<string,FolderNode>,ids:readonly string[]):string[] {
    if(!Array.isArray(ids)||ids.some(id=>!validId(id))||new Set(ids).size!==ids.length)invalid('Invalid or duplicate folder selection.')
    // Custom Content root is a derived fallback, not a membership. It cannot
    // be combined with an explicit lesson/custom folder.
    if(ids.includes(CUSTOM_CONTENT_FOLDER_ID)) {
      if(ids.length!==1)invalid('Custom Content fallback cannot be combined with explicit assignments.')
      return []
    }
    if(ids.some(id=>!allowsExplicitMembership('grammar',nodes.get(id))))invalid('Invalid Grammar folder destination.')
    if(ids.filter(id=>nodes.get(id)?.type==='lesson').length>1)invalid('Choose only one academic lesson per grammar entry.')
    return [...ids]
  }
  function replaceMemberships(snapshot:Snapshot,replacements:ReadonlyMap<string,readonly string[]>) {
    const nodes=new Map(snapshot.nodes.map(n=>[n.id,n]))
    const resolved=new Map([...replacements].map(([id,ids])=>[id,new Set(destinations(nodes,ids))]))
    const desired=snapshot.memberships.filter(m=>!resolved.has(m.entryId)||resolved.get(m.entryId)!.has(m.folderId))
    const existing=new Set(desired.map(m=>m.id))
    for(const [entryId,ids] of resolved)for(const folderId of ids) {
      const id=membershipRecordId(entryId,folderId)
      if(!existing.has(id))desired.push({id,entryId,folderId,position:0})
    }
    return changes('folderMemberships',snapshot.memberships,desired)
  }
  function normalized(input:unknown,entries:readonly GrammarEntry[],excludeId?:string) {
    const result=validateGrammarInput(input,entries,excludeId)
    if(!result.ok)return invalid(result.issues.map(i=>i.path+': '+i.message).join('; '))
    // Legacy records may contain an override; new writes use the grammar name.
    delete result.value.japaneseAnswer
    return result.value
  }
  async function prepareCreate(operationId:string,expected:GrammarRevision,inputs:readonly GrammarCreateInput[],now:number) {
    operation(operationId,now)
    if(!validTime(now)||!Array.isArray(inputs)||!inputs.length)invalid('At least one entry and a valid timestamp are required.')
    const requested=structuredClone(inputs), revision=pin(expected)
    const snapshot=await current(revision)
    const entries:GrammarEntryRecord[]=[...snapshot.entries],cards:GrammarCardRecord[]=[...snapshot.cards]
    const ids=new Set(entries.map(e=>e.id)),names=new Set(entries.map(e=>normalizeGrammarName(e.grammar)))
    const assignments=new Map<string,readonly string[]>()
    for(const row of requested) {
      if(!validId(row.id)||ids.has(row.id))invalid('Invalid or duplicate Grammar entry ID.')
      const input=normalized(row.input,[])
      const key=normalizeGrammarName(input.grammar)
      if(names.has(key))invalid('A grammar entry with this name already exists.')
      names.add(key);ids.add(row.id)
      entries.push({...input,id:row.id,createdAt:now,updatedAt:now,position:0})
      for(const direction of GRAMMAR_RECALL_DIRECTIONS)cards.push(createGrammarCard(row.id,direction,now,0))
      assignments.set(row.id,row.folderIds)
    }
    return plan(snapshot,operationId,[...changes('entries',snapshot.entries,entries),...changes('cards',snapshot.cards,cards),...replaceMemberships(snapshot,assignments)])!
  }
  async function prepareEdit(operationId:string,expected:GrammarRevision,edit:GrammarEditInput,now:number) {
    operation(operationId,now)
    const row=structuredClone(edit), revision=pin(expected)
    const snapshot=await current(revision)
    const before=snapshot.entries.find(e=>e.id===row.id)
    if(!before||!validTime(now)||now<before.updatedAt)return invalid('Entry missing or modification timestamp invalid.')
    const input=normalized(row.input,snapshot.entries,row.id)
    const {position,id,createdAt,updatedAt,...oldInput}=before
    const entry={...input,id,position,createdAt,updatedAt:eq(input,oldInput)?updatedAt:now}
    return plan(snapshot,operationId,[...changes('entries',snapshot.entries,snapshot.entries.map(e=>e.id===id?entry:e)),...replaceMemberships(snapshot,new Map([[id,row.folderIds]]))])
  }
  async function prepareMemberships(operationId:string,expected:GrammarRevision,updates:readonly {entryId:string;folderIds:readonly string[]}[]) {
    operation(operationId)
    const requested=structuredClone(updates),revision=pin(expected)
    const snapshot=await current(revision)
    const ids=new Set(snapshot.entries.map(e=>e.id)),assignments=new Map<string,readonly string[]>()
    for(const update of requested) {
      if(!ids.has(update.entryId)||assignments.has(update.entryId))invalid('Invalid or repeated Grammar entry.')
      assignments.set(update.entryId,update.folderIds)
    }
    return plan(snapshot,operationId,replaceMemberships(snapshot,assignments))
  }
  async function prepareDelete(operationId:string,expected:GrammarRevision,entryIds:readonly string[]) {
    operation(operationId)
    const requested=structuredClone(entryIds),revision=pin(expected)
    const snapshot=await current(revision)
    const ids=new Set(snapshot.entries.map(e=>e.id)),selected=new Set(requested)
    if(!selected.size||selected.size!==requested.length||[...selected].some(id=>!ids.has(id)))invalid('Invalid or repeated Grammar deletion target.')
    const mutations:Mutation[]=[]
    const selectedCards=snapshot.cards.filter(c=>selected.has(c.entryId))
    // History stays lazy: only read the selected cards' events, pinned to
    // the same revision. Atomic cascade covers history, cards, membership, entry.
    for(const card of selectedCards) {
      let sequence=0
      for await(const page of readRepositoryPages(repo,scope,'reviewHistory',{kind:'byCard',cardId:card.id},snapshot.grammarRevision!)) {
        for(const event of page) {
          if(event.cardId!==card.id||event.sequence!==sequence++)corrupt('Invalid Grammar review history sequence.')
          encodeReviewHistory(event)
          mutations.push({store:'reviewHistory',kind:'delete',id:event.id})
        }
      }
      mutations.push({store:'cards',kind:'delete',id:card.id})
    }
    for(const membership of snapshot.memberships)if(selected.has(membership.entryId))mutations.push({store:'folderMemberships',kind:'delete',id:membership.id})
    for(const id of selected)mutations.push({store:'entries',kind:'delete',id})
    return plan(snapshot,operationId,mutations)!
  }
  async function commit(request:Plan) {
    validateMultiScopeCommit(request)
    const [grammar,folder]=request.participants
    if(request.collectionId!==collectionId||!request.operationId.startsWith('grammar:')||request.participants.length!==2||
      grammar.feature!=='grammar'||folder.feature!=='folders'||folder.expectedRevision===null||folder.mutations.length||
      grammar.mutations.some(m=>m.store==='folders'||m.store==='dailyUsage'||(m.store==='reviewHistory'&&m.kind!=='delete')||
        (m.store==='settings'&&(m.kind!=='insert'||grammar.expectedRevision!==null))))invalid('Not a Grammar library transaction.')
    return repo.commitAcrossScopes(request)
  }
  return {read,readReviewDay,prepareCreate,prepareEdit,prepareMemberships,prepareDelete,commit}
}
