import { getNewFolderParent } from '../newFolderParent'
import { renderToStaticMarkup } from 'react-dom/server'
import { createFolderSelectionStore, selectedFolderIds } from '../folderSelectionStore'
import { useFolderSelection } from '../useFolderSelection'
import { createSessionFolderExpansionStorage } from '../useFolderExpansion'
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
  check('New folder uses the highlighted custom folder even when all are checked',getNewFolderParent(nodes,['examples'],()=> 'checked')==='examples')
  check('New folder uses the sole checked custom branch',getNewFolderParent(nodes,[],id=>['grammar','examples'].includes(id)?'checked':'unchecked')==='grammar')
  check('Ambiguous selections use Custom Content root',getNewFolderParent(nodes,['examples','grammar'],()=> 'checked')===CUSTOM_CONTENT_FOLDER_ID&&getNewFolderParent(nodes,[],()=> 'checked')===CUSTOM_CONTENT_FOLDER_ID)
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
  const store=createFolderSelectionStore()
  const snapshotIds=()=>selectedFolderIds(nodes,store.getSnapshot())
  check('Shared selection starts with all folders',snapshotIds().length===nodes.length)
  let changes=0
  const unsubscribe=store.subscribe(()=>{changes++})
  store.selectOnly(nodes,'grammar')
  check('Navigation selects a folder and descendants',snapshotIds().join(',')==='grammar,examples'&&store.getSnapshot().navigatedFolder==='grammar')
  function RemountedView({kind}:{kind:string}) {
    const view=useFolderSelection([...nodes],store)
    return <span>{kind}:{view.selectedIds.join(',')}:{view.currentFolderId}</span>
  }
  const vocab=renderToStaticMarkup(<RemountedView kind="Vocab"/>)
  const grammar=renderToStaticMarkup(<RemountedView kind="Grammar"/>)
  check('Route remount sees same shared checked folders and navigation',vocab.includes('Vocab:grammar,examples:grammar')&&grammar.includes('Grammar:grammar,examples:grammar'))
  check('Loading an empty hierarchy never discards shared selection',selectedFolderIds([],store.getSnapshot()).length===0&&snapshotIds().join(',')==='grammar,examples')
  store.toggle(nodes,'examples')
  check('Checkbox action updates shared snapshot and clears direct navigation',snapshotIds().join(',')==='grammar'&&store.getSnapshot().navigatedFolder===null)
  store.clear()
  check('Clear persists to next mounted panel',renderToStaticMarkup(<RemountedView kind="Review"/>).includes('Review::')&&snapshotIds().length===0)
  store.add(nodes,'examples')
  check('Search result adds folder without replacing other selections',snapshotIds().join(',')==='examples')
  store.selectAll()
  check('Select All remains dynamic for newly created folders',selectedFolderIds([...nodes,{id:'new',name:'New',type:'custom',parentId:CUSTOM_CONTENT_FOLDER_ID}],store.getSnapshot()).includes('new'))
  check('All five actions notify subscribers',changes===5)
  unsubscribe()
  store.clear()
  check('Unsubscribe stops notifications',changes===5)
  const isolated=createFolderSelectionStore()
  check('Isolated selectors do not change shared session',selectedFolderIds(nodes,isolated.getSnapshot()).length===nodes.length&&snapshotIds().length===0)
  const expanded=createSessionFolderExpansionStorage({load:()=>[],save:()=>{throw new Error('storage unavailable')}})
  try {expanded.save(['grammar'])} catch { /* in-memory expansion survives failed persistence */ }
  check('Expansion shared across panels even if persistent save fails',expanded.load().join(',')==='grammar')
  return { passed, failed }
}
