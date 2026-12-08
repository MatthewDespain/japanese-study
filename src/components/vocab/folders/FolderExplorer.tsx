
import { useState } from 'react'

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
  FolderMembership,
  FolderSelectionState
} from '../../../types/folder'

import type {
  VocabularyWord
} from '../../../types/vocab'

import {
  getChildFolders,
  getAncestorIds
} from '../../../utils/folderUtils'

import {
  useFolderExpansion
} from '../../../hooks/useFolderExpansion'

import FolderNode from './FolderNode'
import FolderForm from './FolderForm'
import FolderMoveDialog from './FolderMoveDialog'
import FolderDeleteDialog from './FolderDeleteDialog'

import '../../../styles/folderExplorer.css'


// ========================================
// Component types
// ========================================

interface FolderExplorerProps {

  nodes: FolderNodeData[]

  words: VocabularyWord[]

  memberships: FolderMembership[]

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

  onMove: (
    folderId: string,
    parentId: string
  ) => boolean

  onDelete: (
    folderId: string
  ) => boolean
}


// ========================================
// Dialog state
// ========================================

type FolderDialogState =
  | {
      type: 'create'
      parentId: string
    }
  | {
      type: 'rename'
      folderId: string
    }
  | {
      type: 'move'
      folderId: string
    }
  | {
      type: 'delete'
      folderId: string
    }
  | null


// ========================================
// Folder explorer component
// ========================================

export default function FolderExplorer({
  nodes,
  words,
  memberships,
  getSelectionState,
  onToggleSelection,
  onNavigate,
  onCreate,
  onRename,
  onMove,
  onDelete
}: FolderExplorerProps) {


  // ========================================
  // State
  // ========================================

  const [dialog, setDialog] =
    useState<FolderDialogState>(null)

  const expansion =
    useFolderExpansion()


  // ========================================
  // Root folders
  // ========================================

  const roots = ROOT_FOLDER_IDS.flatMap(
    rootId => {

      const root = nodes.find(
        node => node.id === rootId
      )

      return root ? [root] : []
    }
  )


  // ========================================
  // Active dialog folder
  // ========================================

  const activeFolder =
    dialog && dialog.type !== 'create'

      ? nodes.find(
          node => node.id === dialog.folderId
        )

      : undefined


  // ========================================
  // Open folder dialogs
  // ========================================

  function handleCreate(parentId: string) {

    setDialog({
      type: 'create',
      parentId
    })
  }

  function handleRename(folderId: string) {

    setDialog({
      type: 'rename',
      folderId
    })
  }

  function handleMove(folderId: string) {

    setDialog({
      type: 'move',
      folderId
    })
  }

  function handleDelete(folderId: string) {

    setDialog({
      type: 'delete',
      folderId
    })
  }

  function closeDialog() {
    setDialog(null)
  }


  // ========================================
  // Expand a folder and its ancestors
  // ========================================

  function revealFolder(folderId: string) {

    expansion.expandAll([
      ...expansion.expandedIds,
      ...getAncestorIds(nodes, folderId),
      folderId
    ])
  }


  // ========================================
  // Save new folder
  // ========================================

  function saveNewFolder(
    name: string,
    parentId: string
  ): boolean {

    const saved = onCreate(name, parentId)

    if (saved) {
      revealFolder(parentId)
    }

    return saved
  }


  // ========================================
  // Save moved folder
  // ========================================

  function saveMovedFolder(
    folderId: string,
    parentId: string
  ): boolean {

    const saved = onMove(folderId, parentId)

    if (saved) {
      revealFolder(parentId)
    }

    return saved
  }


  // ========================================
  // Render explorer
  // ========================================

  return (

    <aside
      className="folder-explorer"
      aria-label="Vocabulary folders"
    >


      {/* ========================================
          Explorer header
          ======================================== */}

      <div className="explorer-header">

        <h3>Folders</h3>

        <div className="explorer-header-actions">

          <button
            type="button"
            className="explorer-header-button"
            title="New folder"
            aria-label="New folder"

            onClick={() =>
              handleCreate(
                CUSTOM_CONTENT_FOLDER_ID
              )
            }
          >
            <FolderPlus size={17} />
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

            onClick={() =>
              expansion.collapseAll()
            }
          >
            <ChevronsUp size={17} />
          </button>

        </div>

      </div>


      {/* ========================================
          Dual-root folder tree
          ======================================== */}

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

              onNavigate={onNavigate}

              onCreate={handleCreate}
              onRename={handleRename}
              onMove={handleMove}
              onDelete={handleDelete}
            />

          </div>

        ))}

      </div>


      {/* ========================================
          Create folder dialog
          ======================================== */}

      {dialog?.type === 'create' && (

        <FolderForm
          key={`create:${dialog.parentId}`}
          mode="create"
          nodes={nodes}
          parentId={dialog.parentId}

          onSave={name =>
            saveNewFolder(
              name,
              dialog.parentId
            )
          }

          onClose={closeDialog}
        />

      )}


      {/* ========================================
          Rename folder dialog
          ======================================== */}

      {dialog?.type === 'rename' &&
       activeFolder?.type === 'custom' && (

        <FolderForm
          key={`rename:${activeFolder.id}`}
          mode="rename"
          nodes={nodes}
          folder={activeFolder}

          parentId={
            activeFolder.parentId ??
            CUSTOM_CONTENT_FOLDER_ID
          }

          onSave={name =>
            onRename(
              activeFolder.id,
              name
            )
          }

          onClose={closeDialog}
        />

      )}


      {/* ========================================
          Move folder dialog
          ======================================== */}

      {dialog?.type === 'move' &&
       activeFolder?.type === 'custom' && (

        <FolderMoveDialog
          key={`move:${activeFolder.id}`}
          nodes={nodes}
          folder={activeFolder}
          onMove={saveMovedFolder}
          onClose={closeDialog}
        />

      )}


      {/* ========================================
          Delete folder dialog
          ======================================== */}

      {dialog?.type === 'delete' &&
       activeFolder?.type === 'custom' && (

        <FolderDeleteDialog
          key={`delete:${activeFolder.id}`}
          nodes={nodes}
          folder={activeFolder}
          words={words}
          memberships={memberships}
          onDelete={onDelete}
          onClose={closeDialog}
        />

      )}

    </aside>

  )
}
