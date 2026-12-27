import type { FolderNode } from '../../../../shared/folders/types'
import { buildLibraryFolderTags } from '../../../../shared/library/folderTags'
import { createLocaleComparator } from '../../../../shared/library/sortKeys'
import type { LibraryFolderTag } from '../../../../shared/library/folderTags'
import type { GrammarStudySource } from './grammarStudyPool'

/** Real depth, independent of folder-name length or path separator text. */
function folderDepths(nodes: readonly FolderNode[]) {
  const byId = new Map(nodes.map(node => [node.id, node]))
  const depths = new Map<string, number>()
  // The repository validates topology; guard against malformed callers too.
  for (const node of nodes) {
    const path: string[] = []
    const seen = new Set<string>()
    let id: string | null = node.id
    while (id !== null && !depths.has(id)) {
      const current = byId.get(id)
      if (!current || seen.has(id)) throw new Error('Invalid Grammar study folder hierarchy.')
      seen.add(id)
      path.push(id)
      id = current.parentId
    }
    let depth = id === null ? 0 : depths.get(id)!
    for (const key of path.reverse()) depths.set(key, ++depth)
  }
  return depths
}

const comparePath = createLocaleComparator('en', { sensitivity: 'base' })
const compareExact = createLocaleComparator('en')

/** Prefer academic lessons, then deepest assigned folder, then alphabetical path.
 * Effective fallback membership is already resolved by the repository. */
export function buildGrammarStudyLocations(
  nodes: readonly FolderNode[],
  effectiveFolderIds: GrammarStudySource['effectiveFolderIds'],
): ReadonlyMap<string, string> {
  const depths = folderDepths(nodes)
  const tags = buildLibraryFolderTags([...nodes], effectiveFolderIds)
  const compare = (a: LibraryFolderTag, b: LibraryFolderTag) =>
    Number(b.kind === 'academic') - Number(a.kind === 'academic') ||
    (depths.get(b.id) ?? 0) - (depths.get(a.id) ?? 0) ||
    comparePath(a.path, b.path) || compareExact(a.path, b.path) || a.id.localeCompare(b.id)
  return new Map([...tags].map(([id, choices]) => {
    // No sorting in place: these tags can also serve the Library.
    const best = choices.reduce<LibraryFolderTag | undefined>((current, choice) =>
      !current || compare(choice, current) < 0 ? choice : current, undefined)
    return [id, best?.path ?? '']
  }))
}
