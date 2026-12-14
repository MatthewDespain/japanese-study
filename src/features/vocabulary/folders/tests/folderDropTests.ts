import type { FolderNode } from '../../../../shared/folders/types'
import { folderDropStatus } from '../../../../shared/folders/folderDrop'

export function runFolderDropTests() {
  const nodes: FolderNode[] = [
    { id: 'root', name: 'Custom Content', type: 'root', parentId: null },
    { id: 'usf', name: 'USF', type: 'root', parentId: null },
    { id: 'course', name: 'Japanese III', type: 'course', parentId: 'usf' },
    { id: 'lesson', name: 'Lesson 12', type: 'lesson', parentId: 'course' },
    { id: 'a', name: 'Study', type: 'custom', parentId: 'root' },
    { id: 'child', name: 'Child', type: 'custom', parentId: 'a' },
    { id: 'b', name: 'Review', type: 'custom', parentId: 'root' },
    { id: 'dup', name: ' ＳＴＵＤＹ ', type: 'custom', parentId: 'b' },
  ]
  const before = JSON.stringify(nodes)
  let passed = 0, failed = 0
  function check(label: string, ok: boolean) {
    if (ok) passed++
    else { failed++; console.error(label) }
  }
  check('USF root', folderDropStatus(nodes, 'a', 'usf') === 'move')
  check('Custom root', folderDropStatus(nodes, 'child', 'root') === 'move')
  check('Course', folderDropStatus(nodes, 'a', 'course') === 'move')
  check('Lesson', folderDropStatus(nodes, 'a', 'lesson') === 'move')
  check('Custom', folderDropStatus(nodes, 'b', 'a') === 'move')
  check('Current parent', folderDropStatus(nodes, 'a', 'root') === 'unchanged')
  check('Self', folderDropStatus(nodes, 'a', 'a') === 'invalid')
  check('Descendant', folderDropStatus(nodes, 'a', 'child') === 'invalid')
  check('Duplicate normalized name', folderDropStatus(nodes, 'a', 'b') === 'invalid')
  check('Protected source', ['root','course','lesson'].every(id => folderDropStatus(nodes, id, 'b') === 'invalid'))
  check('Missing source or target', folderDropStatus(nodes, 'missing', 'b') === 'invalid' && folderDropStatus(nodes, 'a', 'missing') === 'invalid')
  check('Immutable input', JSON.stringify(nodes) === before)
  return { passed, failed }
}
