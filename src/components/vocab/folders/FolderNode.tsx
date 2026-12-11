import { canHoverExpand } from '../../../utils/folderDragAssist'
import type { DragEvent, MouseEvent, KeyboardEvent } from 'react'
import { FOLDER_DRAG_TYPE } from '../../../utils/folderDrop'
import { vocabularyDropRequest, VOCABULARY_DRAG_TYPE } from '../../../utils/vocabularyDrop'

import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen
} from 'lucide-react'

import type {
  FolderNode as FolderNodeData,
  FolderSelectionState
} from '../../../types/folder'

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
  vocabularyDragActive?: boolean
  vocabularyDropTargetId?: string | null
  onVocabularyDropTargetChange?: (id: string | null) => void
  onVocabularyDrop?: (folderId: string) => void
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

  onCreate: (
    parentId: string
  ) => void

  onRename: (
    folderId: string
  ) => void

  onDelete: (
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

  const hovered = props.vocabularyDropTargetId === node.id
  const dragActive = Boolean(props.vocabularyDragActive && props.onVocabularyDrop)
  const validDrop = vocabularyDropRequest(node) !== null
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
          folderActive && folderHovered ? (folderValid ? 'vocab-drop-valid' : 'vocab-drop-invalid') : '',
          folderActive && props.folderSourceIds?.includes(node.id) ? 'folder-drag-source' : '',
          dragActive && hovered ? (validDrop ? 'vocab-drop-valid' : 'vocab-drop-invalid') : '',

          selectionState === 'checked'
            ? 'selected'
            : '',

          node.type === 'root'
            ? 'root-folder'
            : ''
        ].join(' ')}

        onContextMenu={event => props.onFolderContextMenu?.(event, node.id)}
        onDragOver={event => {
          if (folderActive && event.dataTransfer.types.includes(FOLDER_DRAG_TYPE)) {
            event.stopPropagation()
            props.onFolderTargetChange?.(node.id)
            if (folderValid) {
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
            } else event.dataTransfer.dropEffect = 'none'
            return
          }
          if (!dragActive || !event.dataTransfer.types.includes(VOCABULARY_DRAG_TYPE)) return
          event.stopPropagation()
          props.onVocabularyDropTargetChange?.(node.id)
          if (validDrop) {
            event.preventDefault()
            event.dataTransfer.dropEffect = node.type === 'root' ? 'move' : 'copy'
          } else {
            event.dataTransfer.dropEffect = 'none'
          }
        }}
        onDragLeave={event => {
          if (folderHovered && (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget))) props.onFolderTargetChange?.(null)
          if (hovered && (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget))) props.onVocabularyDropTargetChange?.(null)
        }}
        onDrop={event => {
          if (folderActive && event.dataTransfer.types.includes(FOLDER_DRAG_TYPE)) {
            event.preventDefault()
            event.stopPropagation()
            props.onFolderTargetChange?.(null)
            if (folderValid) props.onFolderDrop?.(node.id)
            return
          }
          if (!dragActive || !event.dataTransfer.types.includes(VOCABULARY_DRAG_TYPE)) return
          event.preventDefault()
          event.stopPropagation()
          props.onVocabularyDropTargetChange?.(null)
          if (validDrop) props.onVocabularyDrop?.(node.id)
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
          aria-haspopup="menu"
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
