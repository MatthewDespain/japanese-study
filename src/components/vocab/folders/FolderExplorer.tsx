
import {
  FolderPlus,
  ChevronsDown,
  ChevronsUp
} from 'lucide-react'

import {
  CUSTOM_CONTENT_FOLDER_ID,
  ROOT_FOLDER_IDS
} from '../../../types/folder'

import type {
  FolderNode as FolderNodeData,
  FolderSelectionState
} from '../../../types/folder'

import {
  getChildFolders
} from '../../../utils/folderUtils'

import {
  useFolderExpansion
} from '../../../hooks/useFolderExpansion'

import FolderNode from './FolderNode'

import '../../../styles/folderExplorer.css'


interface FolderExplorerProps {

  nodes: FolderNodeData[]

  getSelectionState: (
    folderId: string
  ) => FolderSelectionState

  onToggleSelection: (
    folderId: string
  ) => void

  onNavigate: (
    folderId: string
  ) => void

  onCreate: (
    name: string,
    parentId: string
  ) => boolean

  onRename: (
    folderId: string,
    name: string
  ) => boolean

  onDelete: (
    folderId: string
  ) => boolean
}


function FolderExplorer({
  nodes,
  getSelectionState,
  onToggleSelection,
  onNavigate,
  onCreate,
  onRename,
  onDelete
}: FolderExplorerProps) {

  const expansion = useFolderExpansion()

  const roots = ROOT_FOLDER_IDS.flatMap(
  rootId => {

    const root = nodes.find(
      node => node.id === rootId
    )

    return root ? [root] : []
  }
)

  // ========================================
  // Create folder
  // ========================================

  function handleCreate(
    parentId: string
  ) {

    const name = window.prompt(
      'Enter a folder name:'
    )

    if (name === null) {
      return
    }

    if (onCreate(name, parentId)) {
      expansion.expandFolder(parentId)
    }
  }


  // ========================================
  // Rename folder
  // ========================================

  function handleRename(
    folderId: string
  ) {

    const folder = nodes.find(
      node => node.id === folderId
    )

    if (!folder || folder.type !== 'custom') {
      return
    }

    const name = window.prompt(
      'Rename folder:',
      folder.name
    )

    if (name !== null) {
      onRename(folderId, name)
    }
  }


  // ========================================
  // Delete folder
  // ========================================

  function handleDelete(
    folderId: string
  ) {

    const folder = nodes.find(
      node => node.id === folderId
    )

    if (!folder || folder.type !== 'custom') {
      return
    }

    const confirmed = window.confirm(
      `Delete "${folder.name}" and its subfolders?\n\n` +
      'Vocabulary and flashcard progress will be preserved.'
    )

    if (confirmed) {
      onDelete(folderId)
    }
  }


  // ========================================
  // Render
  // ========================================

  return (
    <aside
      className="folder-explorer"
      aria-label="Vocabulary folders"
    >

      <header className="explorer-header">

        <h3>Folders</h3>

        <div className="explorer-header-actions">

          <button
            type="button"
            className="explorer-header-button"
            title="New folder"
            aria-label="New folder"
            onClick={() =>
              handleCreate(CUSTOM_CONTENT_FOLDER_ID)
            }
          >
            <FolderPlus size={18} />
          </button>

          <button
            type="button"
            className="explorer-header-button"
            title="Expand all"
            aria-label="Expand all folders"
            onClick={() =>
              expansion.expandAll(
                nodes.map(node => node.id)
              )
            }
          >
            <ChevronsDown size={17} />
          </button>

          <button
            type="button"
            className="explorer-header-button"
            title="Collapse all"
            aria-label="Collapse all folders"
            onClick={expansion.collapseAll}
          >
            <ChevronsUp size={17} />
          </button>

        </div>

      </header>

      
      <div className="explorer-tree">

        {roots.map(root => (

          <div
            key={root.id}
            className="explorer-root-branch"
          >

            <FolderNode
              node={root}
              depth={0}

              getChildren={folderId =>
                getChildFolders(nodes, folderId)
              }

              getSelectionState={
                getSelectionState
              }

              isExpanded={
                expansion.isExpanded
              }

              onToggleExpanded={
                expansion.toggleExpanded
              }

              onToggleSelection={
                onToggleSelection
              }

              onNavigate={
                onNavigate
              }

              onCreate={
                handleCreate
              }

              onRename={
                handleRename
              }

              onDelete={
                handleDelete
              }
            />

          </div>

        ))}

      </div>


    </aside>
  )
}

export default FolderExplorer
