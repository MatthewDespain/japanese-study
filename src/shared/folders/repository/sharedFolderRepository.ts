import { RepositoryError } from '../../storage/repository/contracts'
import type { EntryRecord, FolderRecord, MembershipRecord, MultiScopeRepositoryCommit, MultiScopeStudyRepository, RepositoryCommit, RepositoryMutation, RepositoryRecords, RepositoryRevision, RepositoryScope, RepositoryStore } from '../../storage/repository/contracts'
import { readRepositoryPages } from '../../storage/repository/readPages'
import { allocateStablePositions } from '../../storage/repository/stableOrder'
import { membershipRecordId, validateRepositoryScope } from '../../storage/repository/validation'
import { normalizeFolderName, planBulkFolderMove } from '../movement'
import { CUSTOM_CONTENT_FOLDER_ID } from '../types'
import type { FolderNode } from '../types'
import { allowsExplicitMembership, assertFolderModule, FOLDER_MODULES, folderInvalid, orderedFolderRecords, projectModuleFolders, SHARED_FOLDER_FEATURE, validFolderId, validFolderTime, validateSharedFolderTree } from './sharedFolderDomain'
import type { FolderModule, ModuleFolderProjection } from './sharedFolderDomain'

export interface SharedFolderSnapshot {
  revision: RepositoryRevision
  folders: readonly FolderRecord[]
  nodes: readonly FolderNode[]
}
export interface ModuleFolderSnapshot<E extends EntryRecord> extends ModuleFolderProjection<E> {
  module: FolderModule
  revision: RepositoryRevision
  folderRevision: RepositoryRevision
  nodes: readonly FolderNode[]
}
export interface MembershipReplacement {
  entryId: string
  /** Explicit assignments only. Empty array removes them; the default root
   * fallback and existing Vocabulary academic assignment are derived. */
  folderIds: readonly string[]
}

export interface SharedFolderDeletion<R extends RepositoryRecords> {
  folderIds: readonly string[]
  affectedEntries: Readonly<Record<FolderModule, number>>
  request: MultiScopeRepositoryCommit<R>
}

/** Standalone preparation service. No live application wiring or migration.
 * Callers submit the exact returned plan through the trusted repository port;
 * keep that plan for idempotent retry, and re-prepare after a known conflict.
 * Never re-read after a successful replay to manufacture a receipt. */
export function createSharedFolderRepository<R extends RepositoryRecords>(
  repo: MultiScopeStudyRepository<R>, collectionId: string,
  vocabularyAcademicFolders: (entry: R['entries']) => readonly string[]
) {
  const scope = (feature: string): RepositoryScope => ({ collectionId, feature })
  const folderScope = scope(SHARED_FOLDER_FEATURE)
  validateRepositoryScope(folderScope)
  const conflict = () => { throw new RepositoryError('conflict','Folder or module revision changed. Prepare again.') }
  async function revisionFor(partition: RepositoryScope) {
    return (await repo.read(partition,'settings',{kind:'keys',ids:[]})).revision
  }
  async function all<K extends RepositoryStore>(partition: RepositoryScope, store: K, revision: RepositoryRevision): Promise<R[K][]> {
    if (revision === null) {
      const page = await repo.read(partition,store,{kind:'page',filter:{kind:'all'},limit:1},null)
      if (page.revision !== null || page.records.length || page.nextCursor !== null) throw new RepositoryError('corrupt','Uninitialized scope contains records.')
      return []
    }
    const rows: R[K][] = []
    for await (const page of readRepositoryPages(repo,partition,store,{kind:'all'},revision)) rows.push(...page)
    return rows
  }
  async function readHierarchy(): Promise<SharedFolderSnapshot> {
    const revision = await revisionFor(folderScope)
    const folders = orderedFolderRecords(await all(folderScope,'folders',revision))
    return {revision,folders,nodes:validateSharedFolderTree(folders)}
  }
  async function readModuleAt(module: FolderModule, hierarchy: SharedFolderSnapshot): Promise<ModuleFolderSnapshot<R['entries']>> {
    assertFolderModule(module)
    const partition = scope(module)
    const revision = await revisionFor(partition)
    // A live pre-migration module still owns private folder records. Refuse
    // to treat it as migrated; activation/fencing belongs to G.2B.3/4.
    const privateFolders = await repo.read(partition,'folders',{kind:'page',filter:{kind:'all'},limit:1},revision)
    if (privateFolders.records.length || privateFolders.nextCursor !== null) throw new RepositoryError('corrupt','Module still owns private folder records: ' + module)
    const entries = await all(partition,'entries',revision)
    const memberships = await all(partition,'folderMemberships',revision)
    if (await revisionFor(folderScope) !== hierarchy.revision || await revisionFor(partition) !== revision) conflict()
    const projection = projectModuleFolders(module,hierarchy.nodes,entries,memberships,vocabularyAcademicFolders)
    return {...projection,module,revision,folderRevision:hierarchy.revision,nodes:hierarchy.nodes}
  }
  async function readModule(module: FolderModule) {
    return readModuleAt(module,await readHierarchy())
  }
  function assertOperation(id: string, now?: number) {
    if (!validFolderId(id) || (now !== undefined && !validFolderTime(now))) folderInvalid('Invalid operation ID or timestamp.')
  }
  function folderPlan(hierarchy: SharedFolderSnapshot, operationId: string, mutations: RepositoryMutation<R>[]): RepositoryCommit<R> | null {
    return mutations.length ? {scope:folderScope,operationId,expectedRevision:hierarchy.revision,mutations} : null
  }
  function checkName(nodes: readonly FolderNode[], name: string, parentId: string, excludeId?: string) {
    if (typeof name !== 'string' || !normalizeFolderName(name)) folderInvalid('Folder name is required.')
    if (nodes.some(n=>n.id!==excludeId && n.parentId===parentId && normalizeFolderName(n.name)===normalizeFolderName(name))) folderInvalid('A folder with this name already exists in the destination.')
    return name.trim()
  }
  async function prepareCreate(operationId: string, id: string, name: string, now: number, parentId = CUSTOM_CONTENT_FOLDER_ID) {
    assertOperation(operationId,now)
    if (!validFolderTime(now)) folderInvalid('Invalid modification timestamp.')
    const h = await readHierarchy()
    if (!validFolderId(id) || id === 'main' || h.nodes.some(n=>n.id===id)) folderInvalid('Invalid or existing folder ID.')
    if (!h.nodes.some(n=>n.id===parentId)) folderInvalid('Missing parent folder.')
    const record = {id,name:checkName(h.nodes,name,parentId),parentId,createdAt:now,updatedAt:now,position:0}
    const positions = allocateStablePositions(h.folders,[...h.folders.map(f=>f.id),id])
    const next = [...h.folders,record].map((f,i)=>({...f,position:positions[i]}))
    validateSharedFolderTree(next)
    const changes: RepositoryMutation<R>[] = next.slice(0,-1).flatMap((f,i)=>f.position===h.folders[i].position?[]:[{store:'folders',kind:'replace',record:f} as RepositoryMutation<R>])
    changes.push({store:'folders',kind:'insert',record:next.at(-1)!} as RepositoryMutation<R>)
    return folderPlan(h,operationId,changes)!
  }
  async function prepareRename(operationId: string, id: string, name: string, now: number) {
    assertOperation(operationId,now)
    if (!validFolderTime(now)) folderInvalid('Invalid modification timestamp.')
    const h = await readHierarchy()
    const record = h.folders.find(f=>f.id===id)
    if (!record || record.parentId===null) return folderInvalid('Only custom folders can be renamed.')
    const clean = checkName(h.nodes,name,record.parentId,id)
    if (clean===record.name) return null
    if (now<record.updatedAt) folderInvalid('Modification timestamp precedes current folder.')
    return folderPlan(h,operationId,[{store:'folders',kind:'replace',record:{...record,name:clean,updatedAt:now}} as RepositoryMutation<R>])
  }
  async function prepareMove(operationId: string, ids: readonly string[], destination: string, now: number) {
    assertOperation(operationId,now)
    if (!validFolderTime(now)) folderInvalid('Invalid modification timestamp.')
    const requested = [...ids]
    const h = await readHierarchy()
    let changes: string[]
    try { changes = planBulkFolderMove([...h.nodes],requested,destination) } catch (error) { return folderInvalid(String(error)) }
    const moving = new Set(changes)
    const next = h.folders.map(f=>{
      if (!moving.has(f.id)) return f
      if (now<f.updatedAt) folderInvalid('Modification timestamp precedes current folder.')
      return {...f,parentId:destination,updatedAt:now}
    })
    validateSharedFolderTree(next)
    return folderPlan(h,operationId,next.filter(f=>moving.has(f.id)).map(record=>({store:'folders',kind:'replace',record}) as RepositoryMutation<R>))
  }
  async function prepareMemberships(operationId: string, module: FolderModule, updates: readonly MembershipReplacement[]): Promise<MultiScopeRepositoryCommit<R> | null> {
    assertOperation(operationId)
    // Freeze input before async reads so the validated intent cannot change.
    const requested = structuredClone(updates)
    const h = await readHierarchy()
    const m = await readModuleAt(module,h)
    const entries = new Set(m.entries.map(e=>e.id))
    const nodes = new Map(h.nodes.map(n=>[n.id,n]))
    const targets = new Map<string,Set<string>>()
    for (const update of requested) {
      if (!entries.has(update.entryId) || targets.has(update.entryId)) folderInvalid('Invalid or repeated membership entry.')
      const ids = new Set(update.folderIds)
      if (ids.size!==update.folderIds.length || [...ids].some(id=>!allowsExplicitMembership(module,nodes.get(id)))) folderInvalid('Invalid or repeated folder destination.')
      if(module==='kanji' && [...ids].filter(id=>nodes.get(id)?.type==='lesson').length>1) folderInvalid('Choose only one academic lesson per Kanji entry.')
      targets.set(update.entryId,ids)
    }
    const existing = new Map(m.memberships.map(r=>[r.id,r]))
    const desired: MembershipRecord[] = m.memberships.filter(r=>!targets.has(r.entryId) || targets.get(r.entryId)!.has(r.folderId))
    for (const [entryId,ids] of targets) for (const folderId of ids) {
      const id = membershipRecordId(entryId,folderId)
      if (!existing.has(id)) desired.push({id,entryId,folderId,position:0})
    }
    const desiredIds = new Set(desired.map(r=>r.id))
    const positions = allocateStablePositions(m.memberships,desired.map(r=>r.id))
    const mutations: RepositoryMutation<R>[] = m.memberships.filter(r=>!desiredIds.has(r.id)).map(r=>({store:'folderMemberships',kind:'delete',id:r.id}))
    desired.forEach((r,i)=>{
      const old=existing.get(r.id),position=positions[i]
      if (!old || old.position!==position) mutations.push({store:'folderMemberships',kind:old?'replace':'insert',record:{...r,position}} as RepositoryMutation<R>)
    })
    if (!mutations.length) return null
    return {collectionId,operationId,participants:[
      {feature:SHARED_FOLDER_FEATURE,expectedRevision:h.revision,mutations:[]},
      {feature:module,expectedRevision:m.revision,mutations}
    ]}
  }
  async function prepareDelete(operationId: string, ids: readonly string[]): Promise<SharedFolderDeletion<R>> {
    assertOperation(operationId)
    const requested = [...ids]
    const h = await readHierarchy()
    const selected = new Set(requested)
    const custom = new Set(h.folders.map(f=>f.id))
    if (!selected.size || [...selected].some(id=>!custom.has(id))) folderInvalid('Only existing custom folders can be deleted.')
    const children = new Map<string, string[]>()
    for (const f of h.folders) {
      const parent = f.parentId!
      const list = children.get(parent) ?? []
      list.push(f.id)
      children.set(parent,list)
    }
    const deleted = new Set<string>()
    const stack = [...selected]
    while (stack.length) {
      const id = stack.pop()!
      if (deleted.has(id)) continue
      deleted.add(id)
      for (const child of children.get(id) ?? []) stack.push(child)
    }
    const participants: MultiScopeRepositoryCommit<R>['participants'][number][] = [{
      feature:SHARED_FOLDER_FEATURE,expectedRevision:h.revision,mutations:[...deleted].map(id=>({store:'folders',kind:'delete',id}))
    }]
    const affectedEntries = {vocabulary:0,grammar:0,kanji:0}
    for (const module of FOLDER_MODULES) {
      const m = await readModuleAt(module,h)
      const removed = m.memberships.filter(r=>deleted.has(r.folderId))
      affectedEntries[module] = new Set(removed.map(r=>r.entryId)).size
      participants.push({feature:module,expectedRevision:m.revision,mutations:removed.map(r=>({store:'folderMemberships',kind:'delete',id:r.id}))})
    }
    // Commit guards also protect all earlier reads and uninitialized modules.
    return {folderIds:[...deleted],affectedEntries,request:{collectionId,operationId,participants}}
  }
  return {readHierarchy,readModule,prepareCreate,prepareRename,prepareMove,prepareMemberships,prepareDelete}
}
