
import { useState } from 'react'

import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Trash2
} from 'lucide-react'

import type {
  FolderNode as FolderNodeData,
  FolderSelectionState
} from '../../../types/folder'

import FolderCheckbox from './FolderCheckbox'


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

  onDelete: (
    folderId: string
  ) => void
}


function FolderNode(props: FolderNodeProps) {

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
    onDelete
  } = props

  const [menuOpen, setMenuOpen] =
    useState(false)

  const children = getChildren(node.id)

  const hasChildren = children.length > 0

  const expanded = isExpanded(node.id)

  const selectionState =
    getSelectionState(node.id)

  const isCustom = node.type === 'custom'

  const FolderIcon =
    expanded && hasChildren
      ? FolderOpen
      : Folder


  return (
    <div className="explorer-node">

      <div
        className={
          `explorer-row ${
            selectionState === 'checked'
              ? 'selected'
              : ''
          } ${
            node.type === 'root'
              ? 'root-folder'
              : ''
          }`
        }
        style={{
          paddingLeft: `${8 + depth * 16}px`
        }}
      >

        {/* Expand / collapse */}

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


        {/* Folder checkbox */}

        <FolderCheckbox
          state={selectionState}
          label={`Select ${node.name}`}
          onChange={() =>
            onToggleSelection(node.id)
          }
        />


        {/* Folder name and icon */}

        <button
          type="button"
          className="explorer-folder-button"
          title={node.name}
          onClick={() =>
            onNavigate(node.id)
          }
        >

          <FolderIcon
            size={17}
            strokeWidth={1.7}
          />

          <span>
            {node.name}
          </span>

        </button>


        {/* Folder actions */}

        <div className="explorer-menu-wrapper">

          <button
            type="button"
            className="explorer-menu-button"
            aria-label={`Actions for ${node.name}`}
            aria-expanded={menuOpen}
            onClick={() =>
              setMenuOpen(previous => !previous)
            }
          >
            <MoreHorizontal size={17} />
          </button>


          {menuOpen && (
            <>

              <button
                type="button"
                className="explorer-menu-backdrop"
                aria-label="Close folder actions"
                onClick={() => setMenuOpen(false)}
              />

              <div
                className="explorer-context-menu"
                onKeyDown={event => {
                  if (event.key === 'Escape') {
                    setMenuOpen(false)
                  }
                }}
              >

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    onCreate(node.id)
                  }}
                >
                  <FolderPlus size={15} />
                  New subfolder
                </button>


                {isCustom && (
                  <>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false)
                        onRename(node.id)
                      }}
                    >
                      <Pencil size={15} />
                      Rename
                    </button>

                    <div className="explorer-menu-divider" />

                    <button
                      type="button"
                      className="explorer-danger-action"
                      onClick={() => {
                        setMenuOpen(false)
                        onDelete(node.id)
                      }}
                    >
                      <Trash2 size={15} />
                      Delete folder
                    </button>

                  </>
                )}

              </div>

            </>
          )}

        </div>

      </div>


      {/* Recursively render child folders */}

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

export default FolderNode
