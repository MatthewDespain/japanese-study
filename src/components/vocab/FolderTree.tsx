import { useState } from 'react'

import {
  Folder,
  FolderOpen,
  FolderPlus,
  ChevronRight,
  ChevronDown,
  Pencil,
  Trash2,
  LibraryBig
} from 'lucide-react'

import type {
  VocabularyFolder
} from '../../types/folder'

interface FolderTreeProps {
  folders: VocabularyFolder[]
  selectedId: string | null

  onSelect: (id: string | null) => void

  onCreate: (
    name: string,
    parentId: string | null
  ) => boolean

  onRename: (
    id: string,
    name: string
  ) => boolean

  onDelete: (id: string) => boolean
}

function FolderTree({
  folders,
  selectedId,
  onSelect,
  onCreate,
  onRename,
  onDelete
}: FolderTreeProps) {

  const [expandedIds, setExpandedIds] =
    useState<string[]>([])

  function toggleExpanded(id: string) {
    setExpandedIds(previous =>
      previous.includes(id)
        ? previous.filter(item => item !== id)
        : [...previous, id]
    )
  }

  function handleCreate(
    parentId: string | null
  ) {
    const name = window.prompt(
      parentId
        ? 'Enter subfolder name:'
        : 'Enter folder name:'
    )

    if (name === null) {
      return
    }

    if (onCreate(name, parentId) && parentId) {
      setExpandedIds(previous =>
        previous.includes(parentId)
          ? previous
          : [...previous, parentId]
      )
    }
  }

  function handleRename(
    folder: VocabularyFolder
  ) {
    const name = window.prompt(
      'Rename folder:',
      folder.name
    )

    if (name !== null) {
      onRename(folder.id, name)
    }
  }

  function handleDelete(
    folder: VocabularyFolder
  ) {
    const confirmed = window.confirm(
      `Delete "${folder.name}" and its subfolders?\n\n` +
      'Vocabulary and flashcard progress will be preserved.'
    )

    if (confirmed) {
      onDelete(folder.id)
    }
  }

  // Render folders recursively.
  function renderFolders(
    parentId: string | null,
    depth = 0
  ) {
    const children = folders
      .filter(folder =>
        folder.parentId === parentId
      )
      .sort((a, b) =>
        a.name.localeCompare(b.name)
      )

    return children.map(folder => {
      const expanded =
        expandedIds.includes(folder.id)

      const selected =
        selectedId === folder.id

      const hasChildren = folders.some(
        item => item.parentId === folder.id
      )

      const FolderIcon =
        expanded || selected
          ? FolderOpen
          : Folder

      return (
        <div key={folder.id}>

          <div
            className={`folder-row ${
              selected ? 'active' : ''
            }`}
            style={{
              paddingLeft: 10 + depth * 18
            }}
          >

            <button
              type="button"
              className="folder-expand-button"
              aria-label={
                expanded
                  ? 'Collapse folder'
                  : 'Expand folder'
              }
              aria-expanded={expanded}
              disabled={!hasChildren}
              onClick={() =>
                toggleExpanded(folder.id)
              }
            >
              {hasChildren && (
                expanded
                  ? <ChevronDown size={14} />
                  : <ChevronRight size={14} />
              )}
            </button>

            <button
              type="button"
              className="folder-select-button"
              aria-pressed={selected}
              onClick={() =>
                onSelect(folder.id)
              }
            >
              <FolderIcon size={17} />

              <span>{folder.name}</span>
            </button>

            <div className="folder-actions">

              <button
                type="button"
                className="icon-button"
                title="Create subfolder"
                aria-label={
                  `Create subfolder in ${folder.name}`
                }
                onClick={() =>
                  handleCreate(folder.id)
                }
              >
                <FolderPlus size={15} />
              </button>

              <button
                type="button"
                className="icon-button"
                title="Rename folder"
                aria-label={`Rename ${folder.name}`}
                onClick={() =>
                  handleRename(folder)
                }
              >
                <Pencil size={14} />
              </button>

              <button
                type="button"
                className="icon-button danger-button"
                title="Delete folder"
                aria-label={`Delete ${folder.name}`}
                onClick={() =>
                  handleDelete(folder)
                }
              >
                <Trash2 size={14} />
              </button>

            </div>

          </div>

          {expanded &&
            renderFolders(folder.id, depth + 1)}

        </div>
      )
    })
  }

  return (
    <section className="folder-tree">

      <div className="folder-tree-header">
        <h3>Custom folders</h3>

        <button
          type="button"
          className="icon-button"
          title="Create folder"
          aria-label="Create folder"
          onClick={() => handleCreate(null)}
        >
          <FolderPlus size={19} />
        </button>
      </div>

      <button
        type="button"
        className={`folder-all-button ${
          selectedId === null ? 'active' : ''
        }`}
        onClick={() => onSelect(null)}
      >
        <LibraryBig size={17} />
        All vocabulary
      </button>

      {renderFolders(null)}

      {folders.length === 0 && (
        <p className="folder-empty-message">
          Create a folder to organize your vocabulary.
        </p>
      )}

    </section>
  )
}

export default FolderTree