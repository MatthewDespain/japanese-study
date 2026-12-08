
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
import FolderContextMenu from './FolderContextMenu'


// ========================================
// Component types
// ========================================

interface FolderNodeProps {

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

  onMove: (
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
    onNavigate,
    onCreate,
    onRename,
    onMove,
    onDelete
  } = props


  // ========================================
  // Folder state
  // ========================================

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

    <div className="explorer-node">

      <div
        className={[
          'explorer-row',

          selectionState === 'checked'
            ? 'selected'
            : '',

          node.type === 'root'
            ? 'root-folder'
            : ''
        ].join(' ')}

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
          title={node.name}

          onClick={() =>
            onNavigate(node.id)
          }
        >

          <FolderIcon size={17} />

          <span>
            {node.name}
          </span>

        </button>


        {/* Reusable context menu */}

        <FolderContextMenu
          node={node}
          onCreate={onCreate}
          onRename={onRename}
          onMove={onMove}
          onDelete={onDelete}
        />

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
