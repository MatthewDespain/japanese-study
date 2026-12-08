import { useState } from 'react'

import {
  Check,
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen
} from 'lucide-react'

import {
  ROOT_FOLDER_IDS
} from '../../../types/folder'

import type {
  FolderNode
} from '../../../types/folder'

import {
  getChildFolders,
  getAncestorIds,
  getFolderPath
} from '../../../utils/folderUtils'

interface FolderPickerProps {
  nodes: FolderNode[]
  selectedId: string | null
  onSelect: (folderId: string) => void
  disabledIds?: string[]
  label?: string
}

export default function FolderPicker({
  nodes,
  selectedId,
  onSelect,
  disabledIds = [],
  label = 'Select a folder'
}: FolderPickerProps) {

  // Expand both roots and the ancestors
  // of the initially selected folder.

  const [expandedIds, setExpandedIds] =
    useState<string[]>(() => [
      ...new Set([
        ...ROOT_FOLDER_IDS,
        ...(selectedId
          ? getAncestorIds(nodes, selectedId)
          : [])
      ])
    ])

  const disabledSet = new Set(disabledIds)

  function toggleExpanded(folderId: string) {
    setExpandedIds(previous =>
      previous.includes(folderId)
        ? previous.filter(id => id !== folderId)
        : [...previous, folderId]
    )
  }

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

    const selected =
      selectedId === node.id

    const disabled =
      disabledSet.has(node.id)

    const FolderIcon =
      expanded && hasChildren
          ? FolderOpen
          : Folder

    return (
      <div
        key={node.id}
        className="folder-picker-node"
      >
        <div
          className={[
            'folder-picker-row',
            selected ? 'selected' : '',
            disabled ? 'disabled' : ''
          ].join(' ')}
          style={{
            paddingLeft: `${8 + depth * 16}px`
          }}
        >

          <button
            type="button"
            className="folder-picker-expand"
            disabled={!hasChildren}
            aria-label={
              `${expanded ? 'Collapse' : 'Expand'} ${node.name}`
            }
            aria-expanded={
              hasChildren ? expanded : undefined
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

          <button
            type="button"
            className="folder-picker-select"
            disabled={disabled}
            aria-pressed={selected}
            title={getFolderPath(nodes, node.id)}
            onClick={() => onSelect(node.id)}
          >
            <FolderIcon size={17} />

            <span>{node.name}</span>

            {selected && (
              <Check
                size={16}
                className="folder-picker-check"
              />
            )}
          </button>

        </div>

        {expanded && hasChildren && (
          <div className="folder-picker-children">
            {children.map(child =>
              renderNode(child, depth + 1)
            )}
          </div>
        )}

      </div>
    )
  }

  const roots = ROOT_FOLDER_IDS.flatMap(id => {
    const root = nodes.find(node => node.id === id)
    return root ? [root] : []
  })

  return (
    <div
      className="folder-picker"
      role="group"
      aria-label={label}
    >
      {roots.map(root => renderNode(root))}
    </div>
  )
}