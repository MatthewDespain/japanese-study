import { RepositoryError } from '../../storage/repository/contracts'
import type { EntryRecord, FolderRecord, MembershipRecord } from '../../storage/repository/contracts'
import { orderByPosition } from '../../storage/repository/stableOrder'
import { membershipRecordId } from '../../storage/repository/validation'
import { buildFolderNodes, createBuiltInFolders } from '../tree'
import { normalizeFolderName } from '../movement'
import { CUSTOM_CONTENT_FOLDER_ID } from '../types'
import type { FolderNode } from '../types'
import { countFolderItems } from '../folderItemCounts'

export const SHARED_FOLDER_FEATURE = 'folders'
export const FOLDER_MODULES = ['vocabulary', 'grammar', 'kanji'] as const
export type FolderModule = typeof FOLDER_MODULES[number]

export const folderInvalid = (message: string): never => { throw new RepositoryError('invalid-request', message) }
const corrupt = (message: string): never => { throw new RepositoryError('corrupt', message) }
export const validFolderId = (value: unknown): value is string => typeof value === 'string' && !!value.trim() && value === value.trim()
export const validFolderTime = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

export function orderedFolderRecords<T extends EntryRecord>(rows: readonly T[]): T[] {
  try { return orderByPosition(rows) } catch { return corrupt('Invalid stable folder or entry ordering.') }
}

/** Strict canonical tree: never repair malformed persisted topology silently.
 * Existing legitimate custom folders beneath academic nodes are supported. */
export function validateSharedFolderTree(records: readonly FolderRecord[]): FolderNode[] {
  const builtIns = createBuiltInFolders()
  const builtInIds = new Set(builtIns.map(n => n.id))
  const ordered = orderedFolderRecords(records)
  const byId = new Map(ordered.map(f => [f.id, f]))
  const siblings = new Set(builtIns.map(n => JSON.stringify([n.parentId, normalizeFolderName(n.name)])))
  for (const f of ordered) {
    if (!validFolderId(f.id) || f.id === 'main' || builtInIds.has(f.id) ||
        typeof f.name !== 'string' || !normalizeFolderName(f.name) ||
        !validFolderId(f.parentId) || !validFolderTime(f.createdAt) ||
        !validFolderTime(f.updatedAt) || f.updatedAt < f.createdAt) corrupt('Invalid custom folder: ' + f.id)
    const sibling = JSON.stringify([f.parentId, normalizeFolderName(f.name)])
    if (siblings.has(sibling)) corrupt('Duplicate sibling folder name: ' + f.name)
    siblings.add(sibling)
  }
  // Memoize verified ancestor paths; iterative traversal also handles deep trees.
  const verified = new Set(builtInIds)
  for (const f of ordered) {
    const path = new Set<string>()
    let id = f.id
    while (!verified.has(id)) {
      const node = byId.get(id)
      if (!node || path.has(id) || node.parentId === null) return corrupt('Orphan or circular folder: ' + f.id)
      path.add(id)
      id = node.parentId
    }
    for (const visited of path) verified.add(visited)
  }
  return buildFolderNodes(ordered)
}

export function assertFolderModule(module: FolderModule): void {
  if (!FOLDER_MODULES.includes(module)) folderInvalid('Unknown study module.')
}

/** Vocabulary retains its implicit academic assignment adapter; new modules
 * use explicit lesson memberships. Root/course nodes are selection targets. */
export function allowsExplicitMembership(module: FolderModule, node: FolderNode | undefined): boolean {
  return !!node && (node.type === 'custom' || (module !== 'vocabulary' && node.type === 'lesson'))
}

export interface ModuleFolderProjection<E extends EntryRecord> {
  entries: readonly E[]
  memberships: readonly MembershipRecord[]
  effectiveFolderIds: ReadonlyMap<string, readonly string[]>
  counts: ReadonlyMap<string, number>
}

export function projectModuleFolders<E extends EntryRecord>(
  module: FolderModule, nodes: readonly FolderNode[], entries: readonly E[], memberships: readonly MembershipRecord[],
  vocabularyAcademicFolders: (entry: E) => readonly string[]
): ModuleFolderProjection<E> {
  assertFolderModule(module)
  const orderedEntries = orderedFolderRecords(entries)
  const orderedMemberships = orderedFolderRecords(memberships)
  const byId = new Map(nodes.map(n => [n.id,n]))
  const effective = new Map<string, string[]>()
  for (const entry of orderedEntries) {
    if (!validFolderId(entry.id)) corrupt('Invalid entry ID.')
    const implicit = module === 'vocabulary' ? [...vocabularyAcademicFolders(entry)] : []
    if (implicit.some(id => byId.get(id)?.type !== 'lesson')) corrupt('Invalid implicit academic assignment.')
    effective.set(entry.id, [...new Set(implicit)])
  }
  for (const m of orderedMemberships) {
    const ids = effective.get(m.entryId)
    if (!ids || !validFolderId(m.folderId) || !validFolderId(m.entryId) ||
        m.id !== membershipRecordId(m.entryId,m.folderId) ||
        !allowsExplicitMembership(module,byId.get(m.folderId)) || ids.includes(m.folderId)) return corrupt('Invalid folder membership: ' + m.id)
    if(module==='kanji' && byId.get(m.folderId)?.type==='lesson' && ids.some(id=>byId.get(id)?.type==='lesson'))
      corrupt('Kanji entry has multiple academic lessons.')
    ids.push(m.folderId)
  }
  for (const ids of effective.values()) if (!ids.length) ids.push(CUSTOM_CONTENT_FOLDER_ID)
  return { entries: orderedEntries, memberships: orderedMemberships, effectiveFolderIds: effective,
    counts: countFolderItems(nodes, orderedEntries, e=>e.id, e=>effective.get(e.id)!) }
}
