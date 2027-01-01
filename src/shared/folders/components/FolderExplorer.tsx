import { getNewFolderParent } from '../newFolderParent'
import FolderFlaggedFilter from './FolderFlaggedFilter'
import { useFolderNotice } from '../useFolderNotice'
import type { FolderNotice } from '../useFolderNotice'
import { useFolderDragAssist } from '../useFolderDragAssist'
import { planBulkFolderMove } from '../movement'
import { useFolderMoveSelection } from '../useFolderMoveSelection'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { DragEvent, MouseEvent, KeyboardEvent, ReactNode } from 'react'
import { FOLDER_DRAG_TYPE } from '../folderDrop'
import type { FolderEntryDrop } from '../folderDrop'

import {
  FolderPlus,
  ChevronsDown,
  ChevronsUp,
  Search
} from 'lucide-react'

import { CUSTOM_CONTENT_FOLDER_ID, ROOT_FOLDER_IDS } from '../types'

import type { FolderNode as FolderNodeData, FolderSelectionState } from '../types'


import { getChildFolders, getDescendantIds, getAncestorIds, getFolderPath } from '../tree'

import { useFolderExpansion } from '../useFolderExpansion'
import type { FolderExpansionStorage } from '../useFolderExpansion'

import FolderNode from './FolderNode'
import FolderActionsMenu from './FolderActionsMenu'
import FolderForm from './FolderForm'
import FolderManagementDialog from './FolderManagementDialog'



// ========================================
// Component types
// ========================================

interface FolderExplorerProps {
  showFlaggedFilter?: boolean
  onFlaggedChange?: () => void

  itemCounts?: ReadonlyMap<string, number>
  itemCountLabel?: string
  readOnly?: boolean
  renderDeleteDialog?: (ids:readonly string[], onClose:()=>void, onDeleted:()=>void)=>ReactNode
  onDeleteFolders: (ids: readonly string[]) => boolean | Promise<boolean>
  onMoveFolders?: (ids: readonly string[], targetId: string) => boolean | Promise<boolean>
  onFolderMessage?: (message: FolderNotice | null) => void
  folderDragEnabled?: boolean
  entryDrop?: FolderEntryDrop
  expansionStorage: FolderExpansionStorage
  label?: string
  createFolderDescription?: string
  deleteFolderDescription?: string

  nodes: FolderNodeData[]

  memberships: readonly { folderId: string }[]

  getSelectionState: (
    folderId: string
  ) => FolderSelectionState

  onToggleSelection: (
    folderId: string
  ) => void

  onSelectSearchResult: (folderId: string) => void

  onNavigate: (
    folderId: string
  ) => void

  onCreate: (
    name: string,
    parentId: string
  ) => boolean | Promise<boolean>

  onRename: (
    folderId: string,
    name: string
  ) => boolean | Promise<boolean>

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
      type: 'delete'
      ids: string[]
    }
  | null


// ========================================
// Folder explorer component
// ========================================

export default function FolderExplorer({
  nodes,
  itemCounts,
  itemCountLabel,
  readOnly = false,
  onMoveFolders,
  onDeleteFolders,
  renderDeleteDialog,
  onFolderMessage,
  folderDragEnabled = false,
  entryDrop,
  expansionStorage,
  label = 'Folders',
  showFlaggedFilter = false,
  onFlaggedChange,
  createFolderDescription,
  deleteFolderDescription,
  memberships,
  getSelectionState,
  onToggleSelection,
  onNavigate,
  onSelectSearchResult,
  onCreate,
  onRename
}: FolderExplorerProps) {

  const entryDragActive = entryDrop?.active ?? false

  // ========================================
  // State
  // ========================================

  const [dialog, setDialog] =
    useState<FolderDialogState>(null)

  const [folderSearch, setFolderSearch] = useState('')
  const searchQuery = folderSearch.normalize('NFKC').trim().toLowerCase()
  const searchMatches = searchQuery ? nodes.map(node => ({
    node,
    path: getFolderPath(nodes, node.id)
  })).filter(({ node }) => node.name.normalize('NFKC').toLowerCase().includes(searchQuery)) : []

  const moveSelection = useFolderMoveSelection(nodes)
  const [menu, setMenu] = useState<{ id: string; ids: string[]; x: number; y: number; anchor: HTMLButtonElement } | null>(null)
  const menuOrigin = useRef<HTMLButtonElement | null>(null)
  const explorerRef = useRef<HTMLElement>(null)

  const closeMenu = useCallback((restoreFocus: boolean) => {
    setMenu(null)
    if (restoreFocus && menuOrigin.current?.isConnected) menuOrigin.current.focus({ preventScroll: true })
    menuOrigin.current = null
  }, [])

  // Escape clears transient folder selections even when focus is outside the
  // explorer or inside the body-mounted context menu. Checked study folders
  // are a separate persistent filter and must not be cleared here.
  useEffect(() => {
    if (readOnly) return
    function escape(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229 ||
          dialog || document.querySelector('dialog[open], [aria-modal="true"]')) return
      if (moveSelection.selectedIds.length) moveSelection.clear()
      if (menu) closeMenu(false)
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [readOnly, dialog, menu, closeMenu, moveSelection])

  function openMenu(id: string, origin: HTMLButtonElement, x: number, y: number) {
    if (readOnly || dialog || entryDragActive || folderSourceIds.length) return
    const node = nodes.find(item => item.id === id)
    if (!node) return
    const ids = node.type === 'custom' && moveSelection.selectedIds.includes(id) ? [...moveSelection.selectedIds] : [id]
    if (!moveSelection.selectedIds.includes(id)) moveSelection.select(id, false)
    menuOrigin.current = origin
    setMenu({ id, ids, x, y, anchor: origin })
  }

  function handleFolderContext(event: MouseEvent<HTMLDivElement>, id: string) {
    event.preventDefault()
    event.stopPropagation()
    const origin = event.currentTarget.querySelector<HTMLButtonElement>('.explorer-folder-button')
    if (origin) openMenu(id, origin, event.clientX, event.clientY)
  }

  function handleFolderMenuKey(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
    event.preventDefault()
    event.stopPropagation()
    const rect = event.currentTarget.getBoundingClientRect()
    openMenu(id, event.currentTarget, rect.left + 12, rect.bottom)
  }

  function requestFolderDeletion(ids: readonly string[]) {
    if (!ids.length || ids.some(id => nodes.find(node => node.id === id)?.type !== 'custom')) return
    setDialog({ type: 'delete', ids: [...ids] })
  }

  const sourceRef = useRef<readonly string[]>([])
  const [folderSourceIds, setFolderSourceIds] = useState<readonly string[]>([])
  const [folderTargetId, setFolderTargetId] = useState<string | null>(null)
  const [folderMessage, setLocalFolderMessage] = useFolderNotice()

  // Use the library's shared notification area when available.
  function setFolderMessage(message: FolderNotice | null) {
    if (onFolderMessage) onFolderMessage(message)
    else setLocalFolderMessage(message)
  }

  function finishFolderDrag() {
    sourceRef.current = []
    setFolderSourceIds([])
    setFolderTargetId(null)
  }

  function startFolderDrag(event: DragEvent<HTMLButtonElement>, id: string) {
    if (readOnly || !folderDragEnabled || entryDragActive || nodes.find(node => node.id === id)?.type !== 'custom') {
      event.preventDefault()
      return
    }
    closeMenu(false)
    event.stopPropagation()
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(FOLDER_DRAG_TYPE, 'folder')
    const ids = moveSelection.selectedIds.includes(id) ? [...moveSelection.selectedIds] : [id]
    if (!moveSelection.selectedIds.includes(id)) moveSelection.select(id, false)
    sourceRef.current = ids
    setFolderSourceIds(ids)
    const preview = document.createElement('div')
    preview.className = 'drag-preview'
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

  async function handleFolderDrop(targetId: string) {
    const ids = [...sourceRef.current]
    finishFolderDrag()
    if (!ids.length || !folderDragEnabled || entryDragActive || !onMoveFolders) return
    try {
      const changes = planBulkFolderMove(nodes, ids, targetId)
      if (!await onMoveFolders(ids, targetId)) {
        setFolderMessage({ text: 'Unable to move folders. Check the folder storage error.', error: true })
        return
      }
      moveSelection.clear()
      if (changes.length) revealFolder(targetId)
      setFolderMessage({ text: changes.length ? `Moved ${changes.length} folder(s).` : 'Folders already in this location.', error: false })
    } catch (cause) {
      setFolderMessage({ text: cause instanceof Error ? cause.message : 'Invalid folder movement.', error: true })
    }
  }

  const expansion =
    useFolderExpansion(expansionStorage)
  const treeRef = useRef<HTMLDivElement>(null)
  const temporaryExpandedIds = useFolderDragAssist(
    treeRef,
    entryDragActive || (folderDragEnabled && folderSourceIds.length > 0),
    entryDrop?.mimeType
  )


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
    dialog?.type === 'rename'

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

  async function saveNewFolder(
    name: string,
    parentId: string
  ): Promise<boolean> {

    const saved = await onCreate(name, parentId)

    if (saved) {
      revealFolder(parentId)
    }

    return saved
  }


  async function saveDeletedFolders(ids: readonly string[]): Promise<boolean> {
    const count = new Set(ids.flatMap(id => getDescendantIds(nodes, id))).size
    if (!await onDeleteFolders(ids)) return false
    moveSelection.clear()
    setFolderMessage({ text: `Deleted ${count} folder(s).`, error: false })
    return true
  }

  // ========================================
  // Render explorer
  // ========================================

  return (

    <aside
      className="folder-explorer"
      aria-label={label}
      tabIndex={-1}
      ref={explorerRef}
      onKeyDown={event => {
        if (readOnly) return
        if (!(event.target instanceof HTMLElement) || event.target.closest('dialog, input, textarea, select, [role="menu"]')) return
        if (dialog || menu || entryDragActive || folderSourceIds.length) return
        if (event.key === 'Escape') {
          moveSelection.clear()
          if (event.target.closest('.explorer-folder-button')) event.currentTarget.focus({ preventScroll: true })
          return
        }
        const folderId = event.target.closest<HTMLElement>('.explorer-folder-button')?.dataset.folderId
        const ids = moveSelection.selectedIds
        if (event.repeat) return
        if (event.key === 'Delete' && ids.length) {
          event.preventDefault()
          requestFolderDeletion(ids)
        } else if (event.key === 'F2' && ids.length === 1) {
          event.preventDefault()
          handleRename(ids[0])
        } else if (event.key === 'Insert' && folderId && ids.length <= 1) {
          event.preventDefault()
          handleCreate(folderId)
        }
      }}
    >


      {/* ========================================
          Explorer header
          ======================================== */}

      <div className="explorer-header">

        <h3>Folders</h3>

        <div className="explorer-header-actions">

          {!readOnly && <button
            type="button"
            className="explorer-header-button"
            title="New folder"
            aria-label="New folder"

            onClick={() =>
              handleCreate(
                getNewFolderParent(nodes, moveSelection.selectedIds, getSelectionState)
              )
            }
          >
            <FolderPlus size={17} />
          </button>}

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
        <div className="explorer-folder-search">
          <Search size={14} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search folders"
            placeholder="Search folders..."
            value={folderSearch}
            onChange={event => setFolderSearch(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                setFolderSearch('')
              }
            }}
          />
        </div>
      </div>
      {searchQuery && (
        <div className="explorer-search-results" aria-label="Folder search results">
          <p role="status">{searchMatches.length} matching folder(s)</p>
          {searchMatches.map(({ node, path }) => (
            <button key={node.id} type="button" title={path} onClick={() => {
              revealFolder(node.id)
              onSelectSearchResult(node.id)
              setFolderSearch('')
            }}>
              <strong>{node.name}</strong>
              <span>{path}</span>
            </button>
          ))}
        </div>
      )}

      {/* ========================================
          Dual-root folder tree
          ======================================== */}

      {folderMessage && <div key={folderMessage.sequence} className={folderMessage.error ? 'error-notice' : 'folder-notice'} role={folderMessage.error ? 'alert' : 'status'}>{folderMessage.text}</div>}
      <div className="explorer-tree" ref={treeRef}>

        {roots.map(root => (

          <div
            key={root.id}
            className="explorer-root-branch"
          >

            <FolderNode
              node={root}
              itemCounts={itemCounts}
              itemCountLabel={itemCountLabel}
              onFolderContextMenu={readOnly ? undefined : handleFolderContext}
              onFolderMenuKey={readOnly ? undefined : handleFolderMenuKey}
              folderDragEnabled={!readOnly && folderDragEnabled && !entryDragActive && Boolean(onMoveFolders)}
              folderSourceIds={folderSourceIds}
              moveSelectedIds={moveSelection.selectedIds}
              onFolderSelect={readOnly ? undefined : (id, additive) => {
                moveSelection.select(id, additive)
                if (!additive) onNavigate(id)
              }}
              folderTargetId={folderTargetId}
              getFolderDropStatus={getDropStatus}
              onFolderDragStart={startFolderDrag}
              onFolderDragEnd={finishFolderDrag}
              onFolderTargetChange={setFolderTargetId}
              onFolderDrop={handleFolderDrop}
              entryDrop={readOnly ? undefined : entryDrop}
              depth={0}

              getChildren={folderId =>
                getChildFolders(nodes, folderId)
              }

              getSelectionState={
                getSelectionState
              }

              isExpanded={
                id => expansion.isExpanded(id) || temporaryExpandedIds.includes(id)
              }

              onToggleExpanded={
                expansion.toggleExpanded
              }

              onToggleSelection={
                onToggleSelection
              }

              onNavigate={onNavigate}

            />

          </div>

        ))}

      </div>


      {showFlaggedFilter && <FolderFlaggedFilter onChange={onFlaggedChange} />}

      {!readOnly && menu && (
        <FolderActionsMenu
          key={menu.id}
          x={menu.x} y={menu.y} anchor={menu.anchor} count={menu.ids.length}
          custom={menu.ids.every(id => nodes.find(node => node.id === id)?.type === 'custom')}
          onClose={closeMenu}
          onCreate={() => handleCreate(menu.id)}
          onRename={() => handleRename(menu.id)}
          onDelete={() => requestFolderDeletion(menu.ids)}
        />
      )}

      {/* ========================================
          Create folder dialog
          ======================================== */}

      {!readOnly && dialog?.type === 'create' && (

        <FolderForm
          key={`create:${dialog.parentId}`}
          mode="create"
          description={createFolderDescription}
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

      {!readOnly && dialog?.type === 'rename' &&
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


      {!readOnly && dialog?.type === 'delete' && (
        (renderDeleteDialog ? renderDeleteDialog(dialog.ids,closeDialog,()=>{moveSelection.clear();closeDialog()}) : <FolderManagementDialog
          key={`${dialog.type}:${dialog.ids.join(',')}`}
          selectedIds={dialog.ids}
          nodes={nodes}
          memberships={memberships}
          description={deleteFolderDescription}
          onDelete={saveDeletedFolders}
          onClose={closeDialog}
        />)
      )}

    </aside>

  )
}
