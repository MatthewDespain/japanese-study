import type { FolderData, VocabularyFolder } from '../types/folder'
import { CUSTOM_CONTENT_FOLDER_ID, USF_FOLDER_ID } from '../../../../shared/folders/types'
import { buildVocabularyFolderNodes as buildFolderNodes } from '../utils/vocabularyFolderMembership'
import { applyBulkFolderMove, planBulkFolderMove } from '../../../../shared/folders/movement'

export function runBulkFolderMoveTests() {
  const root = CUSTOM_CONTENT_FOLDER_ID
  const folder = (id: string, name: string, parentId: string): VocabularyFolder => ({ id, name, parentId, createdAt: 1, updatedAt: 1 })
  const data: FolderData = { version: 3, folders: [folder('a', 'Alpha', root), folder('b', 'Beta', root), folder('c', 'Child', 'a'), folder('d', 'Destination', root), folder('e', ' ＡＬＰＨＡ ', 'b'), folder('f', 'Beta', 'd')], memberships: [{ folderId: 'c', wordId: 'word' }] }
  const nodes = buildFolderNodes(data.folders)
  const original = JSON.stringify(data)
  let passed = 0, failed = 0
  function check(label: string, ok: boolean) { if (ok) passed++; else { failed++; console.error(label) } }
  function rejects(ids: string[], target: string) { try { applyBulkFolderMove(data, ids, target, 2); return false } catch { return true } }
  const moved = applyBulkFolderMove(data, ['a', 'b'], USF_FOLDER_ID, 2)
  check('Two moves', moved.folders.filter(f => ['a','b'].includes(f.id)).every(f => f.parentId === USF_FOLDER_ID))
  check('Child preserved', moved.folders.find(f => f.id === 'c')?.parentId === 'a')
  check('Membership array preserved', moved.memberships === data.memberships)
  check('Moved timestamps', moved.folders.filter(f => ['a','b'].includes(f.id)).every(f => f.updatedAt === 2 && f.createdAt === 1))
  check('Unmoved records preserved', moved.folders.find(f => f.id === 'c') === data.folders[2])
  check('Parent and child collapse', planBulkFolderMove(nodes, ['c','a'], 'd').join() === 'a')
  check('Duplicate selected IDs', planBulkFolderMove(nodes, ['a','a'], 'd').join() === 'a')
  check('No-op reference', applyBulkFolderMove(data, ['a','b'], root, 2) === data)
  check('Mixed no-op and move', planBulkFolderMove(nodes, ['d','c'], root).join() === 'c')
  check('Self rejection', rejects(['a','b'], 'a'))
  check('Descendant rejection', rejects(['a','b'], 'c'))
  check('Protected rejection', rejects(['a',root], 'd'))
  check('Missing source', rejects(['a','missing'], 'd'))
  check('Missing destination', rejects(['a'], 'missing'))
  check('Empty selection', rejects([], 'd'))
  check('Existing sibling conflict', rejects(['a','b'], 'd'))
  check('Selected name conflict', rejects(['a','e'], 'd'))
  check('Input unchanged', JSON.stringify(data) === original)
  return { passed, failed }
}
