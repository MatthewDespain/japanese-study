import { RepositoryError, REPOSITORY_STORES } from './contracts'
import type { MultiScopeStudyRepository, MultiScopeRepositoryCommit, RepositoryMutation, RepositoryRevision, RepositoryScope, RepositoryStore, RepositoryRecords, MembershipRecord, ReviewHistoryRecord } from './contracts'
import { canonicalJson } from './indexeddb/requestDigest'
import { allocateStablePositions, orderByPosition } from './stableOrder'
import { membershipRecordId, validateMultiScopeCommit } from './validation'
import { readRepositoryPages } from './readPages'
import { createSharedFolderRepository } from '../../folders/repository/sharedFolderRepository'
import { allowsExplicitMembership } from '../../folders/repository/sharedFolderDomain'
import { readSharedFolderAuthority } from '../../folders/repository/sharedFolderAuthority'
import type { FolderNode } from '../../folders/types'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../folders/types'
import { encodeReviewHistory } from './indexeddb/reviewCodec'

export interface StructuredStudyCreateInput<I> { id:string; input:I; folderIds:readonly string[] }
export interface StructuredStudyPolicy<R extends RepositoryRecords,I,K extends 'grammarRevision'|'kanjiRevision'> {
  feature:'grammar'|'kanji'
  label:string
  revisionKey:K
  identityLabel:string
  initialSettings:R['settings']
  validateEntry(record:R['entries']):void
  validateCards(entries:readonly R['entries'][],cards:readonly R['cards'][]):void
  validateSettings(settings:R['settings']):void
  validateMemberships?(nodes:readonly FolderNode[],memberships:readonly MembershipRecord[]):void
  validateDeletionHistory?(card:R['cards'],history:readonly ReviewHistoryRecord[]):void
  entryKey(entry:R['entries']):string
  normalize(input:unknown,entries:readonly R['entries'][],excludeId?:string):I
  createEntry(input:I,id:string,now:number):R['entries']
  editEntry(input:I,before:R['entries'],now:number):R['entries']
  updatedAt(entry:R['entries']):number
  createCards(entryId:string,now:number):R['cards'][]
}
const invalid=(message:string):never=>{throw new RepositoryError('invalid-request',message)}
const corrupt=(message:string):never=>{throw new RepositoryError('corrupt',message)}
const validId=(v:unknown):v is string=>typeof v==='string'&&!!v.trim()&&v===v.trim()
const validTime=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&Number.isFinite(new Date(v).getTime())
const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)

function changes<Records extends RepositoryRecords,K extends 'entries'|'cards'|'folderMemberships'>(store:K,before:readonly Records[K][],desired:readonly Records[K][]):RepositoryMutation<Records>[] {
  const positions=allocateStablePositions(before,desired.map(r=>r.id))
  const old=new Map(before.map(r=>[r.id,r]))
  const mutations:RepositoryMutation<Records>[]=[]
  desired.forEach((row,i)=>{
    const record={...row,position:positions[i]}
    const previous=old.get(row.id)
    if(!previous||(previous!==row||previous.position!==positions[i])&&!eq(previous,record))mutations.push({store,kind:previous?'replace':'insert',record} as RepositoryMutation<Records>)
    old.delete(row.id)
  })
  for(const id of old.keys())mutations.push({store,kind:'delete',id})
  return mutations
}

 /** Shared, revision-guarded library preparation. The injected port is
 * trusted; this is neither a live connection nor a public client mutation API.
 * On unknown outcome replay the identical plan; on conflict prepare again. */
export function createStructuredStudyRepository<R extends RepositoryRecords,I,K extends 'grammarRevision'|'kanjiRevision'>(
  repo:MultiScopeStudyRepository<R>,collectionId:string,policy:StructuredStudyPolicy<R,I,K>
) {
  type Records=R
  type Mutation=RepositoryMutation<R>
  type Plan=MultiScopeRepositoryCommit<R>
  type Revision=Record<K,RepositoryRevision>&{folderRevision:string}
  const {feature,label,revisionKey}=policy
  const pin=(expected:Revision)=>({moduleRevision:expected[revisionKey],folderRevision:expected.folderRevision})

  const scope:RepositoryScope={collectionId,feature}
  const folders=createSharedFolderRepository(repo,collectionId,()=>[])
  async function all<K extends RepositoryStore>(store:K,revision:RepositoryRevision):Promise<Records[K][]> {
    if(revision===null) {
      const page=await repo.read(scope,store,{kind:'page',filter:{kind:'all'},limit:1},null)
      if(page.records.length||page.nextCursor!==null)corrupt('Uninitialized '+label+' contains '+store)
      return []
    }
    const rows:Records[K][]=[]
    for await(const page of readRepositoryPages(repo,scope,store,{kind:'all'},revision)) rows.push(...page)
    return rows
  }
  async function readSnapshot() {
    const authority=await readSharedFolderAuthority(repo,collectionId)
    if(!authority)throw new RepositoryError('unavailable','Activate shared folder storage before using '+label+'.')
    const module=await folders.readModule(feature)
    if(module.folderRevision!==authority.revision)throw new RepositoryError('conflict','Shared hierarchy changed. Reload '+label+'.')
    const moduleRevision=module.revision
    const cards=orderByPosition(await all('cards',moduleRevision))
    const settings=await all('settings',moduleRevision)
    if(moduleRevision===null) {
      // Ensure a never-initialized scope contains no orphaned study records.
      for(const store of REPOSITORY_STORES) if(!['entries','folderMemberships','folders','cards','settings'].includes(store))await all(store,moduleRevision)
    } else if(settings.length!==1)corrupt('Missing or duplicate '+label+' settings.')
    const names=new Set<string>()
    for(const entry of module.entries) {
      policy.validateEntry(entry)
      const key=policy.entryKey(entry)
      if(names.has(key))corrupt('Duplicate stored '+label+' '+policy.identityLabel+'.')
      names.add(key)
    }
    policy.validateCards(module.entries,cards)
    if(settings[0])policy.validateSettings(settings[0])
    policy.validateMemberships?.(module.nodes,module.memberships)
    // Source of truth is one pinned revision pair, including folder authority.
    await repo.read(scope,'settings',{kind:'keys',ids:[]},moduleRevision)
    await repo.read({collectionId,feature:'folders'},'settings',{kind:'keys',ids:[]},authority.revision)
    return {...module,cards,settings:settings[0] as R['settings']|undefined,folderRevision:authority.revision}
  }
  type Snapshot=Awaited<ReturnType<typeof readSnapshot>>
  async function read() {
    const snapshot=await readSnapshot()
    return {...snapshot,...({[revisionKey]:snapshot.revision} as Record<K,RepositoryRevision>)}
  }
  async function current(expected:ReturnType<typeof pin>) {
    const snapshot=await readSnapshot()
    if(snapshot.revision!==expected.moduleRevision||snapshot.folderRevision!==expected.folderRevision)throw new RepositoryError('conflict',label+' or shared folders changed. Reload before editing.')
    return snapshot
  }
  function operation(operationId:string,now?:number) {
    if(!validId(operationId)||(now!==undefined&&!validTime(now)))invalid('Invalid operation ID or timestamp.')
  }
  function plan(snapshot:Snapshot,operationId:string,mutations:Mutation[]):Plan|null {
    if(!mutations.length)return null
    if(snapshot.revision===null)mutations.push({store:'settings',kind:'insert',record:{...policy.initialSettings}})
    return {collectionId,operationId:feature+':'+operationId,participants:[
      {feature,expectedRevision:snapshot.revision,mutations},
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
    if(ids.some(id=>!allowsExplicitMembership(feature,nodes.get(id))))invalid('Invalid '+label+' folder destination.')
    if(ids.filter(id=>nodes.get(id)?.type==='lesson').length>1)invalid('Choose only one academic lesson per '+feature+' entry.')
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
    return changes<R,'folderMemberships'>('folderMemberships',snapshot.memberships,desired)
  }
  async function prepareCreate(operationId:string,expected:Revision,inputs:readonly StructuredStudyCreateInput<I>[],now:number) {
    operation(operationId,now)
    if(!validTime(now)||!Array.isArray(inputs)||!inputs.length)invalid('At least one entry and a valid timestamp are required.')
    const requested=structuredClone(inputs), revision=pin(expected)
    const snapshot=await current(revision)
    const entries:R['entries'][]=[...snapshot.entries],cards:R['cards'][]=[...snapshot.cards]
    const ids=new Set(entries.map(e=>e.id)),names=new Set(entries.map(e=>policy.entryKey(e)))
    const assignments=new Map<string,readonly string[]>()
    for(const row of requested) {
      if(!validId(row.id)||ids.has(row.id))invalid('Invalid or duplicate '+label+' entry ID.')
      const input=policy.normalize(row.input,[])
      const entry=policy.createEntry(input,row.id,now)
      const key=policy.entryKey(entry)
      if(names.has(key))invalid('A '+feature+' entry with this '+policy.identityLabel+' already exists.')
      names.add(key);ids.add(row.id)
      entries.push(entry)
      cards.push(...policy.createCards(row.id,now))
      assignments.set(row.id,row.folderIds)
    }
    return plan(snapshot,operationId,[...changes<R,'entries'>('entries',snapshot.entries,entries),...changes<R,'cards'>('cards',snapshot.cards,cards),...replaceMemberships(snapshot,assignments)])!
  }
  async function prepareEdit(operationId:string,expected:Revision,edit:StructuredStudyCreateInput<I>,now:number) {
    operation(operationId,now)
    const row=structuredClone(edit), revision=pin(expected)
    const snapshot=await current(revision)
    const before=snapshot.entries.find(e=>e.id===row.id)
    if(!before||!validTime(now)||now<policy.updatedAt(before))return invalid('Entry missing or modification timestamp invalid.')
    const input=policy.normalize(row.input,snapshot.entries,row.id)
    const id=before.id,entry=policy.editEntry(input,before,now)
    return plan(snapshot,operationId,[...changes<R,'entries'>('entries',snapshot.entries,snapshot.entries.map(e=>e.id===id?entry:e)),...replaceMemberships(snapshot,new Map([[id,row.folderIds]]))])
  }
  async function prepareMemberships(operationId:string,expected:Revision,updates:readonly {entryId:string;folderIds:readonly string[]}[]) {
    operation(operationId)
    const requested=structuredClone(updates),revision=pin(expected)
    const snapshot=await current(revision)
    const ids=new Set(snapshot.entries.map(e=>e.id)),assignments=new Map<string,readonly string[]>()
    for(const update of requested) {
      if(!ids.has(update.entryId)||assignments.has(update.entryId))invalid('Invalid or repeated '+label+' entry.')
      assignments.set(update.entryId,update.folderIds)
    }
    return plan(snapshot,operationId,replaceMemberships(snapshot,assignments))
  }
  async function prepareDelete(operationId:string,expected:Revision,entryIds:readonly string[]) {
    operation(operationId)
    const requested=structuredClone(entryIds),revision=pin(expected)
    const snapshot=await current(revision)
    const ids=new Set(snapshot.entries.map(e=>e.id)),selected=new Set(requested)
    if(!selected.size||selected.size!==requested.length||[...selected].some(id=>!ids.has(id)))invalid('Invalid or repeated '+label+' deletion target.')
    const mutations:Mutation[]=[]
    const selectedCards=snapshot.cards.filter(c=>selected.has(c.entryId))
    // History stays lazy: only read the selected cards' events, pinned to
    // the same revision. Atomic cascade covers history, cards, membership, entry.
    for(const card of selectedCards) {
      let sequence=0
      const events:ReviewHistoryRecord[]=[]
      for await(const page of readRepositoryPages(repo,scope,'reviewHistory',{kind:'byCard',cardId:card.id},snapshot.revision!)) {
        for(const event of page) {
          if(event.cardId!==card.id||event.sequence!==sequence++)corrupt('Invalid '+label+' review history sequence.')
          encodeReviewHistory(event)
          if(policy.validateDeletionHistory)events.push(event)
          mutations.push({store:'reviewHistory',kind:'delete',id:event.id})
        }
      }
      policy.validateDeletionHistory?.(card,events)
      mutations.push({store:'cards',kind:'delete',id:card.id})
    }
    for(const membership of snapshot.memberships)if(selected.has(membership.entryId))mutations.push({store:'folderMemberships',kind:'delete',id:membership.id})
    for(const id of selected)mutations.push({store:'entries',kind:'delete',id})
    return plan(snapshot,operationId,mutations)!
  }
  async function commit(request:Plan) {
    validateMultiScopeCommit(request)
    const [module,folder]=request.participants
    if(request.collectionId!==collectionId||!request.operationId.startsWith(feature+':')||request.participants.length!==2||
      module.feature!==feature||folder.feature!=='folders'||folder.expectedRevision===null||folder.mutations.length||
      module.mutations.some(m=>m.store==='folders'||m.store==='dailyUsage'||(m.store==='reviewHistory'&&m.kind!=='delete')||
        (m.store==='settings'&&(m.kind!=='insert'||module.expectedRevision!==null))))invalid('Not a '+label+' library transaction.')
    return repo.commitAcrossScopes(request)
  }
  return {read,prepareCreate,prepareEdit,prepareMemberships,prepareDelete,commit}
}
