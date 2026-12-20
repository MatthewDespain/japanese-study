export function getMembershipFolderIds<Membership extends { folderId: string }>(
  entryId: string,
  memberships: readonly Membership[],
  getEntryId: (membership: Membership) => string,
  isAllowedFolder: (folderId: string) => boolean
): string[] {
  const folders = new Set<string>()
  for (const membership of memberships) {
    if (getEntryId(membership) === entryId && isAllowedFolder(membership.folderId)) {
      folders.add(membership.folderId)
    }
  }
  return [...folders]
}

export function getEntriesInFolders<Entry>(
  entries: readonly Entry[],
  folderIds: ReadonlySet<string>,
  getFolderIds: (entry: Entry) => readonly string[]
): Entry[] {
  return entries.filter(entry => getFolderIds(entry).some(id => folderIds.has(id)))
}

/** Snapshot index: rebuild after membership or allowed-folder changes. */
export function buildMembershipIndex<Membership extends { folderId: string }>(
  memberships: readonly Membership[],
  getEntryId: (membership: Membership) => string,
  isAllowedFolder: (folderId: string) => boolean
): ReadonlyMap<string, ReadonlySet<string>> {
  const index = new Map<string, Set<string>>()
  for (const membership of memberships) {
    if (!isAllowedFolder(membership.folderId)) continue
    const id = getEntryId(membership)
    let folders = index.get(id)
    if (!folders) { folders = new Set(); index.set(id, folders) }
    folders.add(membership.folderId)
  }
  return index
}
