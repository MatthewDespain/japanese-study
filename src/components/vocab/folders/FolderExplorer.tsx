import { useFolderDragAssist } from '../../../hooks/useFolderDragAssist'
import { planBulkFolderMove } from '../../../utils/bulkFolderMove'
import { useFolderMoveSelection } from '../../../hooks/useFolderMoveSelection'

import { useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { FOLDER_DRAG_TYPE } from '../../../utils/folderDrop'
import '../../../styles/vocabularyDragDrop.css'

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

  onMoveFolders?: (ids: readonly string[], targetId: string) => boolean
  onFolderMessage?: (message: { text: string; error: boolean } | null) => void
  folderDragEnabled?: boolean
  vocabularyDragActive?: boolean
  vocabularyDropTargetId?: string | null
  onVocabularyDropTargetChange?: (id: string | null) => void
  onVocabularyDrop?: (folderId: string, replace: boolean) => void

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
  onMoveFolders,
  onFolderMessage,
  folderDragEnabled = false,
  vocabularyDragActive = false,
  vocabularyDropTargetId,
  onVocabularyDropTargetChange,
  onVocabularyDrop,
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

  const moveSelection = useFolderMoveSelection(nodes)
  const sourceRef = useRef<readonly string[]>([])
  const [folderSourceIds, setFolderSourceIds] = useState<readonly string[]>([])
  const [folderTargetId, setFolderTargetId] = useState<string | null>(null)
  const [folderMessage, setLocalFolderMessage] = useState<{ text: string; error: boolean } | null>(null)

  // Use the library's shared notification area when available.
  function setFolderMessage(message: { text: string; error: boolean } | null) {
    if (onFolderMessage) onFolderMessage(message)
    else setLocalFolderMessage(message)
  }

  useEffect(() => {
    if (!folderMessage || folderMessage.error) return
    const timer = window.setTimeout(() => setLocalFolderMessage(null), 5000)
    return () => window.clearTimeout(timer)
  }, [folderMessage])

  function finishFolderDrag() {
    sourceRef.current = []
    setFolderSourceIds([])
    setFolderTargetId(null)
  }

  function startFolderDrag(event: DragEvent<HTMLButtonElement>, id: string) {
    if (!folderDragEnabled || vocabularyDragActive || nodes.find(node => node.id === id)?.type !== 'custom') {
      event.preventDefault()
      return
    }
    event.stopPropagation()
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(FOLDER_DRAG_TYPE, 'folder')
    const ids = moveSelection.selectedIds.includes(id) ? [...moveSelection.selectedIds] : [id]
    if (!moveSelection.selectedIds.includes(id)) moveSelection.select(id, false)
    sourceRef.current = ids
    setFolderSourceIds(ids)
    const preview = document.createElement('div')
    preview.className = 'vocab-drag-preview'
    preview.textContent = `${ids.length} selected folder(s)`
    document.body.append(preview)
    event.dataTransfer.setDragImage(preview, 12, 12)
    window.setTimeout(() => preview.remove(), 0)
    setFolderTargetId(null)
    setFolderMessage(null)
  }

  function getDropStatus(targetId: string): 'move' | 'unchanged' | 'invalid' {
    if (!folderDragEnabled || !onMoveFolders || !folderSourceIds.length) return 'invalid'
    try {
      return planBulkFolderMove(nodes, folderSourceIds, targetId).length ? 'move' : 'unchanged'
    } catch { return 'invalid' }
  }

  function handleFolderDrop(targetId: string) {
    const ids = [...sourceRef.current]
    finishFolderDrag()
    if (!ids.length || !folderDragEnabled || vocabularyDragActive || !onMoveFolders) return
    try {
      const changes = planBulkFolderMove(nodes, ids, targetId)
      if (!onMoveFolders(ids, targetId)) {
        setFolderMessage({ text: 'Unable to move folders. Check the folder storage error.', error: true })
        return
      }
      moveSelection.clear()
      if (changes.length) revealFolder(targetId)
      setFolderMessage({ text: changes.length ? `Moved ${changes.length} ${changes.length === 1 ? 'folder' : 'folders'}.` : 'Folders already in this location.', error: false })
    } catch (cause) {
      setFolderMessage({ text: cause instanceof Error ? cause.message : 'Invalid folder movement.', error: true })
    }
  }

  const expansion =
    useFolderExpansion()
  const treeRef = useRef<HTMLDivElement>(null)
  useFolderDragAssist(treeRef, vocabularyDragActive || (folderDragEnabled && folderSourceIds.length > 0), expansion.expandFolder)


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
      onKeyDown={event => {
        if (event.key === 'Escape' && !(event.target instanceof Element && event.target.closest('dialog, input, textarea'))) {
          moveSelection.clear()
        }
      }}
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

      {folderMessage && <div className={folderMessage.error ? 'vocab-error' : 'vocab-drop-status'} role={folderMessage.error ? 'alert' : 'status'}>{folderMessage.text}</div>}
      <div className="explorer-tree" ref={treeRef}>

        {roots.map(root => (

          <div
            key={root.id}
            className="explorer-root-branch"
          >

            <FolderNode
              node={root}
              folderDragEnabled={folderDragEnabled && !vocabularyDragActive && Boolean(onMoveFolders)}
              folderSourceIds={folderSourceIds}
              moveSelectedIds={moveSelection.selectedIds}
              onFolderSelect={(id, additive) => {
                moveSelection.select(id, additive)
                if (!additive) onNavigate(id)
              }}
              folderTargetId={folderTargetId}
              getFolderDropStatus={getDropStatus}
              onFolderDragStart={startFolderDrag}
              onFolderDragEnd={finishFolderDrag}
              onFolderTargetChange={setFolderTargetId}
              onFolderDrop={handleFolderDrop}
              vocabularyDragActive={vocabularyDragActive}
              vocabularyDropTargetId={vocabularyDropTargetId}
              onVocabularyDropTargetChange={onVocabularyDropTargetChange}
              onVocabularyDrop={onVocabularyDrop}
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
