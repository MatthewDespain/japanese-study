import { canHoverExpand } from '../folderDragAssist'
import type { DragEvent, MouseEvent, KeyboardEvent } from 'react'
import { FOLDER_DRAG_TYPE } from '../folderDrop'
import type { FolderEntryDrop } from '../folderDrop'

import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen
} from 'lucide-react'

import type { FolderNode as FolderNodeData, FolderSelectionState } from '../types'

import FolderCheckbox from './FolderCheckbox'


// ========================================
// Component types
// ========================================

interface FolderNodeProps {

  onFolderContextMenu?: (event: MouseEvent<HTMLDivElement>, id: string) => void
  onFolderMenuKey?: (event: KeyboardEvent<HTMLButtonElement>, id: string) => void
  folderDragEnabled?: boolean
  folderSourceIds?: readonly string[]
  moveSelectedIds?: readonly string[]
  onFolderSelect?: (id: string, additive: boolean) => void
  folderTargetId?: string | null
  getFolderDropStatus?: (id: string) => 'move' | 'unchanged' | 'invalid'
  onFolderDragStart?: (event: DragEvent<HTMLButtonElement>, id: string) => void
  onFolderDragEnd?: () => void
  onFolderTargetChange?: (id: string | null) => void
  onFolderDrop?: (id: string) => void
  entryDrop?: FolderEntryDrop
  itemCounts?: ReadonlyMap<string, number>
  itemCountLabel?: string
  node: FolderNodeData
  depth: number

  getChildren: (
    folderId: string
  ) => FolderNodeData[]

  getSelectionState: (
    folderId: string
  ) => FolderSelectionState

  isExpanded: (
    folderId: string
  ) => boolean

  onToggleExpanded: (
    folderId: string
  ) => void

  onToggleSelection: (
    folderId: string
  ) => void

  onNavigate: (
    folderId: string
  ) => void

}


// ========================================
// Recursive folder node
// ========================================

export default function FolderNode(
  props: FolderNodeProps
) {

  const {
    node,
    depth,
    getChildren,
    getSelectionState,
    isExpanded,
    onToggleExpanded,
    onToggleSelection,
    onNavigate
  } = props


  // ========================================
  // Folder state
  // ========================================

  const entryDrop = props.entryDrop
  const hovered = entryDrop?.targetId === node.id
  const dragActive = entryDrop?.active ?? false
  const dropEffect = dragActive ? entryDrop?.getDropEffect(node) : null
  const folderActive = Boolean(props.folderSourceIds?.length && props.folderDragEnabled && !dragActive)
  const folderHovered = props.folderTargetId === node.id
  const folderValid = props.getFolderDropStatus?.(node.id) !== 'invalid' && Boolean(props.getFolderDropStatus)
  const children = getChildren(node.id)

  const hasChildren = children.length > 0

  const expanded = isExpanded(node.id)

  const selectionState =
    getSelectionState(node.id)

  const FolderIcon =
      expanded && hasChildren
        ? FolderOpen
        : Folder


  function acceptDrag(event: DragEvent<HTMLDivElement>) {
    if (folderActive && event.dataTransfer.types.includes(FOLDER_DRAG_TYPE)) {
      event.stopPropagation()
      props.onFolderTargetChange?.(node.id)
      if (folderValid) {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
      } else event.dataTransfer.dropEffect = 'none'
      return
    }
    if (!entryDrop?.active || !event.dataTransfer.types.includes(entryDrop.mimeType)) return
    event.stopPropagation()
    entryDrop.onTargetChange(node.id)
    if (dropEffect) {
      event.preventDefault()
      event.dataTransfer.dropEffect = dropEffect
    } else {
      event.dataTransfer.dropEffect = 'none'
    }
  }

  // ========================================
  // Render folder
  // ========================================

  return (

    <div className="explorer-node" data-folder-branch-id={node.id}>

      <div
        data-folder-hover-expand={canHoverExpand(hasChildren, expanded, dragActive, folderActive, folderValid) ? node.id : undefined}
        className={[
          'explorer-row',
          props.moveSelectedIds?.includes(node.id) ? 'folder-move-selected' : '',
          folderActive && folderHovered ? (folderValid ? 'folder-drop-valid' : 'folder-drop-invalid') : '',
          folderActive && props.folderSourceIds?.includes(node.id) ? 'folder-drag-source' : '',
          dragActive && hovered ? (dropEffect ? 'folder-drop-valid' : 'folder-drop-invalid') : '',

          selectionState === 'checked'
            ? 'selected'
            : '',

          node.type === 'root'
            ? 'root-folder'
            : ''
        ].join(' ')}

        onContextMenuCapture={event => props.onFolderContextMenu?.(event, node.id)}
        onDragEnter={acceptDrag}
        onDragOver={acceptDrag}
        onDragLeave={event => {
          if (folderHovered && (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget))) props.onFolderTargetChange?.(null)
          if (hovered && (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget))) entryDrop?.onTargetChange(null)
        }}
        onDrop={event => {
          if (folderActive && event.dataTransfer.types.includes(FOLDER_DRAG_TYPE)) {
            event.preventDefault()
            event.stopPropagation()
            props.onFolderTargetChange?.(null)
            if (folderValid) props.onFolderDrop?.(node.id)
            return
          }
          if (!entryDrop?.active || !event.dataTransfer.types.includes(entryDrop.mimeType)) return
          event.preventDefault()
          event.stopPropagation()
          entryDrop.onTargetChange(null)
          if (dropEffect) {
            event.dataTransfer.dropEffect = dropEffect
            entryDrop.onDrop(node.id)
          }
        }}
        style={{
          paddingLeft: `${8 + depth * 16}px`
        }}
      >


        {/* Expand or collapse */}

        <button
          type="button"
          className="explorer-expand-button"
          disabled={!hasChildren}

          aria-label={
            `${expanded ? 'Collapse' : 'Expand'} ${node.name}`
          }

          aria-expanded={
            hasChildren ? expanded : undefined
          }

          onClick={() =>
            onToggleExpanded(node.id)
          }
        >

          {hasChildren && (
            expanded
              ? <ChevronDown size={15} />
              : <ChevronRight size={15} />
          )}

        </button>


        {/* Folder selection checkbox */}

        <FolderCheckbox
          state={selectionState}

          label={`Select ${node.name}`}

          onChange={() =>
            onToggleSelection(node.id)
          }
        />


        {/* Folder navigation */}

        <button
          type="button"
          className="explorer-folder-button"
          draggable={Boolean(props.folderDragEnabled && node.type === 'custom')}
          onDragStart={event => props.onFolderDragStart?.(event, node.id)}
          onDragEnd={() => props.onFolderDragEnd?.()}
          title={node.name}
          data-folder-id={node.id}
          aria-haspopup={props.onFolderContextMenu ? "menu" : undefined}
          onKeyDown={event => props.onFolderMenuKey?.(event, node.id)}

          aria-pressed={node.type === 'custom' && props.onFolderSelect ? Boolean(props.moveSelectedIds?.includes(node.id)) : undefined}
          onClick={event => {
            if (props.onFolderSelect) props.onFolderSelect(node.id, event.ctrlKey || event.metaKey)
            else onNavigate(node.id)
          }}
        >

          <FolderIcon size={17} />

          <span>
            {node.name}
          </span>

        </button>
        {props.itemCounts && <span className="explorer-item-count" title={`${props.itemCounts.get(node.id) ?? 0} ${props.itemCountLabel ?? 'eligible cards'}`} aria-label={`${props.itemCounts.get(node.id) ?? 0} ${props.itemCountLabel ?? 'eligible cards'}`}>{props.itemCounts.get(node.id) ?? 0}</span>}

      </div>


      {/* Recursive child folders */}

      {expanded && hasChildren && (

        <div className="explorer-children">

          {children.map(child => (

            <FolderNode
              {...props}
              key={child.id}
              node={child}
              depth={depth + 1}
            />

          ))}

        </div>

      )}

    </div>

  )
}
