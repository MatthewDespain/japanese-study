import { useState } from 'react'
import type { FormEvent } from 'react'

import { Folder, FolderPlus } from 'lucide-react'

import type {
  FolderNode
} from '../../../types/folder'

import {
  getFolderPath
} from '../../../utils/folderUtils'

import FolderDialog from './FolderDialog'

interface FolderFormProps {
  mode: 'create' | 'rename'
  nodes: FolderNode[]
  parentId: string
  folder?: FolderNode
  onSave: (name: string) => boolean
  onClose: () => void
}

function normalizeName(name: string): string {
  return name
    .normalize('NFKC')
    .trim()
    .toLowerCase()
}

export default function FolderForm({
  mode,
  nodes,
  parentId,
  folder,
  onSave,
  onClose
}: FolderFormProps) {

  const isRenaming = mode === 'rename'

  const [name, setName] = useState(
    isRenaming ? folder?.name ?? '' : ''
  )

  const [error, setError] = useState('')

  const parentPath =
    getFolderPath(nodes, parentId)

  const cleanedName = name.trim()

  const duplicate = nodes.some(node =>
    node.parentId === parentId &&
    node.id !== folder?.id &&
    normalizeName(node.name) ===
      normalizeName(cleanedName)
  )

  function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()

    if (!cleanedName) {
      setError('Enter a folder name.')
      return
    }

    if (duplicate) {
      setError(
        'A folder with this name already exists in this location.'
      )
      return
    }

    if (onSave(cleanedName)) {
      onClose()
    } else {
      setError(
        'Unable to save the folder. Check your browser storage and try again.'
      )
    }
  }

  return (
    <FolderDialog
      title={
        isRenaming ? 'Rename folder' : 'New folder'
      }
      description={
        isRenaming
          ? 'Choose a new name for this folder.'
          : 'Create a folder to organize your vocabulary.'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit}>

        <div className="folder-dialog-content">

          <div className="folder-dialog-location">

            <span className="folder-dialog-label">
              {isRenaming ? 'Current location' : 'Parent folder'}
            </span>

            <div className="folder-dialog-location-row">
              <Folder size={18} />
              <span>{parentPath}</span>
            </div>

          </div>

          <label className="folder-dialog-field">

            <span>Folder name</span>

            <input
              type="text"
              value={name}
              placeholder="e.g. JLPT N4"
              autoFocus
              autoComplete="off"
              aria-invalid={Boolean(error || duplicate)}
              onChange={event => {
                setName(event.target.value)
                setError('')
              }}
            />

          </label>

          {cleanedName && (
            <div className="folder-dialog-preview">

              <span className="folder-dialog-label">
                {isRenaming ? 'New folder path' : 'Folder path'}
              </span>

              <div>
                {parentPath} / {cleanedName}
              </div>

            </div>
          )}

          {(error || duplicate) && (
            <div
              className="folder-dialog-error"
              role="alert"
            >
              {error ||
                'A folder with this name already exists in this location.'}
            </div>
          )}

        </div>

        <footer className="folder-dialog-footer">

          <button
            type="button"
            className="secondary-button"
            onClick={onClose}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="primary-button"
            disabled={!cleanedName || duplicate}
          >
            {!isRenaming && <FolderPlus size={16} />}

            {isRenaming
              ? 'Save changes'
              : 'Create folder'}
          </button>

        </footer>

      </form>
    </FolderDialog>
  )
}