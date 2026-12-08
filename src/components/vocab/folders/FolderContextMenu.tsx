import { useState } from 'react'

import {
  MoreHorizontal,
  FolderPlus,
  FolderInput,
  Pencil,
  Trash2
} from 'lucide-react'

import type {
  FolderNode
} from '../../../types/folder'

interface FolderContextMenuProps {
  node: FolderNode
  onCreate: (parentId: string) => void
  onRename: (folderId: string) => void
  onMove: (folderId: string) => void
  onDelete: (folderId: string) => void
}

export default function FolderContextMenu({
  node,
  onCreate,
  onRename,
  onMove,
  onDelete
}: FolderContextMenuProps) {

  const [open, setOpen] = useState(false)

  const isCustom = node.type === 'custom'

  function handleAction(action: () => void) {
    setOpen(false)
    action()
  }

  return (
    <div
      className="explorer-menu-wrapper"
      onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation()
          setOpen(false)
        }
      }}
    >

      <button
        type="button"
        className="explorer-menu-button"
        aria-label={`Actions for ${node.name}`}
        aria-expanded={open}
        onClick={() => setOpen(previous => !previous)}
      >
        <MoreHorizontal size={17} />
      </button>

      {open && (
        <>
          <button
            type="button"
            className="explorer-menu-backdrop"
            aria-label="Close folder actions"
            tabIndex={-1}
            onClick={() => setOpen(false)}
          />

          <div className="explorer-context-menu">

            <button
              type="button"
              onClick={() =>
                handleAction(() => onCreate(node.id))
              }
            >
              <FolderPlus size={15} />
              New subfolder
            </button>

            {isCustom && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    handleAction(() => onRename(node.id))
                  }
                >
                  <Pencil size={15} />
                  Rename
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleAction(() => onMove(node.id))
                  }
                >
                  <FolderInput size={15} />
                  Move folder
                </button>

                <div className="explorer-menu-divider" />

                <button
                  type="button"
                  className="explorer-danger-action"
                  onClick={() =>
                    handleAction(() => onDelete(node.id))
                  }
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
  )
}