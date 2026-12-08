
import { useState } from 'react'

import {
  Check,
  ChevronRight,
  ChevronDown,
  Circle,
  CircleDot,
  Square,
  SquareCheck,
  Folder,
  FolderOpen
} from 'lucide-react'

import {
  ROOT_FOLDER_IDS,
  CUSTOM_CONTENT_FOLDER_ID
} from '../../../types/folder'

import type {
  FolderNode
} from '../../../types/folder'

import {
  getChildFolders,
  getAncestorIds,
  getFolderPath
} from '../../../utils/folderUtils'

import '../../../styles/folderDialogs.css'


// ========================================
// Component properties
// ========================================

interface FolderPickerProps {

  nodes: FolderNode[]

  selectedId: string | null

  onSelect: (
    folderId: string
  ) => void

  disabledIds?: string[]

  label?: string

  mode?: 'single' | 'assignment'

  selectedCustomIds?: string[]

}


// ========================================
// Folder picker component
// ========================================

export default function FolderPicker({

  nodes,
  selectedId,
  onSelect,
  disabledIds = [],
  label = 'Select a folder',
  mode = 'single',
  selectedCustomIds = []

}: FolderPickerProps) {


  // ========================================
  // Initial expansion
  // ========================================

  const [expandedIds, setExpandedIds] =
    useState<string[]>(() => {

      const initialSelections = [
        ...(selectedId ? [selectedId] : []),
        ...selectedCustomIds
      ]

      const ancestors =
        initialSelections.flatMap(id =>
          getAncestorIds(nodes, id)
        )

      return [
        ...new Set([
          ...ROOT_FOLDER_IDS,
          ...ancestors
        ])
      ]
    })


  // ========================================
  // Selection configuration
  // ========================================

  const isAssignmentMode =
    mode === 'assignment'

  const disabledSet =
    new Set(disabledIds)

  const selectedCustomSet =
    new Set(selectedCustomIds)

  const usingDefaultLocation =
    selectedId === null &&
    selectedCustomIds.length === 0


  // ========================================
  // Toggle folder expansion
  // ========================================

  function toggleExpanded(
    folderId: string
  ) {

    setExpandedIds(previous =>

      previous.includes(folderId)

        ? previous.filter(
            id => id !== folderId
          )

        : [...previous, folderId]

    )
  }


  // ========================================
  // Render recursive folder node
  // ========================================

  function renderNode(
    node: FolderNode,
    depth = 0
  ) {

    const children =
      getChildFolders(nodes, node.id)

    const hasChildren =
      children.length > 0

    const expanded =
      expandedIds.includes(node.id)

    const isLesson =
      node.type === 'lesson'

    const isCustom =
      node.type === 'custom'

    const isDefaultFolder =
      node.id === CUSTOM_CONTENT_FOLDER_ID


    // ========================================
    // Determine whether folder is selectable
    // ========================================

    const assignable =
      !isAssignmentMode ||
      isLesson ||
      isCustom

    const disabled =
      disabledSet.has(node.id)

    const canSelect =
      assignable && !disabled


    // ========================================
    // Determine selected state
    // ========================================

    const selected = isAssignmentMode

      ? (
          isLesson &&
          selectedId === node.id
        ) ||
        (
          isCustom &&
          selectedCustomSet.has(node.id)
        )

      : selectedId === node.id


    // ========================================
    // Determine folder icon
    // ========================================

    const FolderIcon =
      expanded && hasChildren
        ? FolderOpen
        : Folder


    // ========================================
    // Determine assignment indicator
    // ========================================

    const AssignmentIcon = isLesson

      ? selected
        ? CircleDot
        : Circle

      : selected
        ? SquareCheck
        : Square


    // ========================================
    // Render folder row
    // ========================================

    return (

      <div
        key={node.id}
        className="folder-picker-node"
      >

        <div
          className={[
            'folder-picker-row',

            selected
              ? 'selected'
              : '',

            disabled
              ? 'disabled'
              : '',

            !assignable
              ? 'navigation-only'
              : ''
          ].join(' ')}

          style={{
            paddingLeft: `${8 + depth * 16}px`
          }}
        >


          {/* ========================================
              Expand/collapse button
              ======================================== */}

          <button
            type="button"
            className="folder-picker-expand"
            disabled={!hasChildren}

            aria-label={
              `${expanded ? 'Collapse' : 'Expand'} ${node.name}`
            }

            aria-expanded={
              hasChildren
                ? expanded
                : undefined
            }

            onClick={() =>
              toggleExpanded(node.id)
            }
          >

            {hasChildren && (

              expanded

                ? <ChevronDown size={15} />

                : <ChevronRight size={15} />

            )}

          </button>


          {/* ========================================
              Selectable folder
              ======================================== */}

          {assignable ? (

            <button
              type="button"
              className="folder-picker-select"
              disabled={!canSelect}
              aria-pressed={selected}

              title={
                getFolderPath(nodes, node.id)
              }

              onClick={() =>
                onSelect(node.id)
              }
            >

              {isAssignmentMode && (

                <AssignmentIcon
                  size={15}

                  className={[
                    'folder-assignment-indicator',

                    selected
                      ? 'active'
                      : ''
                  ].join(' ')}

                  aria-hidden="true"
                />

              )}

              <FolderIcon size={17} />

              <span>
                {node.name}
              </span>

              {!isAssignmentMode && selected && (

                <Check
                  size={16}
                  className="folder-picker-check"
                />

              )}

            </button>

          ) : (


            /* ========================================
               Navigation-only folder
               ======================================== */

            <button
              type="button"
              className="folder-picker-select folder-picker-navigation"

              disabled={
                !hasChildren || disabled
              }

              title={
                getFolderPath(nodes, node.id)
              }

              onClick={() =>
                toggleExpanded(node.id)
              }
            >

              <FolderIcon size={17} />

              <span>
                {node.name}
              </span>

              {isDefaultFolder &&
               usingDefaultLocation && (

                <small className="folder-picker-default">
                  Default
                </small>

              )}

            </button>

          )}

        </div>


        {/* ========================================
            Recursive child folders
            ======================================== */}

        {expanded && hasChildren && (

          <div className="folder-picker-children">

            {children.map(child =>
              renderNode(
                child,
                depth + 1
              )
            )}

          </div>

        )}

      </div>

    )
  }


  // ========================================
  // Root folders
  // ========================================

  const roots = ROOT_FOLDER_IDS.flatMap(
    id => {

      const root = nodes.find(
        node => node.id === id
      )

      return root ? [root] : []
    }
  )


  // ========================================
  // Render folder picker
  // ========================================

  return (

    <div
      className={[
        'folder-picker',

        isAssignmentMode
          ? 'assignment-mode'
          : ''
      ].join(' ')}

      role="group"
      aria-label={label}
    >

      {roots.map(root =>
        renderNode(root)
      )}

    </div>

  )
}
