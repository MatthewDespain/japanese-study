import { createRevisionedStore } from '../storage/revisionedStore'
import type { StringStorage } from '../storage/revisionedStore'
import { buildFolderNodes, getAncestorIds } from './tree'
import { CUSTOM_CONTENT_FOLDER_ID, ROOT_FOLDER_IDS } from './types'
import type { FolderData } from './types'

export interface FolderStorage<Membership extends { folderId: string }> {
  createEmpty(): FolderData<Membership>
  load(): FolderData<Membership>
  save(data: FolderData<Membership>): void
}

type FolderStorageOptions<Membership extends { folderId: string }> = {
  key: string
  version: number
  migrate: (data: FolderData<Membership>) => FolderData<Membership>
  storage?: StringStorage
  beforeWrite?: () => void
}

export function createFolderStorage<Membership extends { folderId: string }>({
  key, version, migrate, storage, beforeWrite
}: FolderStorageOptions<Membership>): FolderStorage<Membership> {
  function createEmpty(): FolderData<Membership> {
    return { version, folders: [], memberships: [] }
  }

  const store = createRevisionedStore({
    key, createEmpty, beforeWrite,
    decode: raw => migrate(JSON.parse(raw) as FolderData<Membership>),
    encode: data => JSON.stringify({ ...data, version }),
    getStorage: () => storage ?? localStorage
  })
  return { createEmpty, load: () => store.loadSnapshot().data, save: store.save }
}

type FolderNormalizationOptions<Membership> = {
  version: number
  getEntryId: (membership: Membership) => unknown
  legacyVersions?: readonly number[]
  legacyRootId?: string
}

export function normalizeFolderData<Membership extends { folderId: string }>(
  data: FolderData<Membership>,
  { version, getEntryId, legacyVersions = [], legacyRootId }: FolderNormalizationOptions<Membership>
): FolderData<Membership> {
  if (!data || !Array.isArray(data.folders) || !Array.isArray(data.memberships)) {
    throw new Error('Invalid folder data.')
  }
  if (data.version !== version && !legacyVersions.includes(data.version)) {
    throw new Error('Unsupported folder storage version.')
  }

  const usedIds = new Set(buildFolderNodes([]).map(node => node.id))
  if (legacyRootId !== undefined) usedIds.add(legacyRootId)

  const normalizedParents = data.folders.map(folder => {
    if (
      !folder || typeof folder.id !== 'string' || !folder.id || usedIds.has(folder.id) ||
      typeof folder.name !== 'string' || !folder.name.trim() ||
      (folder.parentId !== null && typeof folder.parentId !== 'string')
    ) {
      throw new Error('Invalid custom folder.')
    }
    usedIds.add(folder.id)
    const parentId = folder.parentId === null || folder.parentId === legacyRootId
      ? CUSTOM_CONTENT_FOLDER_ID
      : folder.parentId
    return { ...folder, parentId }
  })

  const nodes = buildFolderNodes(normalizedParents)
  const validIds = new Set(nodes.map(node => node.id))
  const folders = normalizedParents.map(folder => {
    const ancestors = getAncestorIds(nodes, folder.id)
    const connectedToRoot = ROOT_FOLDER_IDS.some(id => ancestors.includes(id))
    // Recover orphaned and circular branches under Custom Content.
    return validIds.has(folder.parentId) && connectedToRoot
      ? folder
      : { ...folder, parentId: CUSTOM_CONTENT_FOLDER_ID }
  })

  const customIds = new Set(folders.map(folder => folder.id))
  const seen = new Set<string>()
  const memberships = data.memberships.filter(membership => {
    if (!membership) return false
    const entryId = getEntryId(membership)
    if (typeof entryId !== 'string' || !entryId || !customIds.has(membership.folderId)) return false
    const key = JSON.stringify([membership.folderId, entryId])
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  return { version, folders, memberships }
}
