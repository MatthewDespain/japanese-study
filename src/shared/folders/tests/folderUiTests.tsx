import { renderToStaticMarkup } from 'react-dom/server'
import FolderExplorer from '../components/FolderExplorer'
import FolderPicker from '../components/FolderPicker'
import { buildFolderNodes, getCourseFolderId } from '../tree'
import { CUSTOM_CONTENT_FOLDER_ID } from '../types'

export function runFolderUiTests() {
  let passed = 0
  let failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else {
      failed++
      console.error(label)
    }
  }

  const courseId = getCourseFolderId('Japanese I')
  const nodes = buildFolderNodes([
    { id: 'grammar', name: 'Grammar notes', parentId: CUSTOM_CONTENT_FOLDER_ID, createdAt: 1, updatedAt: 1 },
    { id: 'examples', name: 'Examples', parentId: 'grammar', createdAt: 1, updatedAt: 1 }
  ])
  const noop = () => {}
  const save = () => true
  const explorer = renderToStaticMarkup(
    <FolderExplorer
      nodes={nodes}
      label="Grammar folders"
      itemCounts={new Map([['examples',2]])}
      itemCountLabel="grammar points"
      expansionStorage={{ load: () => [CUSTOM_CONTENT_FOLDER_ID, 'grammar'], save: noop }}
      memberships={[{ folderId: 'examples' }]}
      getSelectionState={() => 'unchecked'}
      onToggleSelection={noop}
      onSelectSearchResult={noop}
      onNavigate={noop}
      onCreate={save}
      onRename={save}
      onDeleteFolders={save}
    />
  )
  check('Explorer uses the supplied library label', explorer.includes('aria-label="Grammar folders"') && !explorer.includes('Vocabulary'))
  check('Explorer opens branches from the supplied expansion store', explorer.includes('data-folder-branch-id="examples"'))

  check('Explorer count label is module-specific', explorer.includes('aria-label="2 grammar points"'))

  const options = {
    defaultFolderId: CUSTOM_CONTENT_FOLDER_ID,
    getSelectionKind: (node: typeof nodes[number]) => {
      if (node.id === courseId) return 'single' as const
      return node.id === 'examples' ? 'multiple' as const : null
    }
  }
  const assignmentPicker = renderToStaticMarkup(<FolderPicker
    nodes={nodes}
    onSelect={noop}
    assignment={{ ...options, selectedIds: [courseId, 'examples'] }}
  />)
  check('A library can mark a course as a single-choice destination',
    assignmentPicker.includes('aria-pressed="true" title="USF Modern Japanese / Japanese I"'))
  check('A library can select a nested folder as a multiple-choice destination',
    assignmentPicker.includes('aria-pressed="true" title="Custom Content / Grammar notes / Examples"'))
  check('A library can make a parent navigation-only',
    assignmentPicker.includes('class="folder-picker-select folder-picker-navigation" title="Custom Content / Grammar notes"'))

  const defaultPicker = renderToStaticMarkup(<FolderPicker
    nodes={nodes} onSelect={noop} assignment={{ ...options, selectedIds: [] }}
  />)
  check('The picker shows the configured default without a selection', defaultPicker.includes('class="folder-picker-default">Default'))

  const singlePicker = renderToStaticMarkup(<FolderPicker nodes={nodes} onSelect={noop} selectedId={courseId} />)
  check('The single-folder picker uses the supplied selection',
    singlePicker.includes('aria-pressed="true" title="USF Modern Japanese / Japanese I"') &&
    !singlePicker.includes('assignment-mode'))
  return { passed, failed }
}
