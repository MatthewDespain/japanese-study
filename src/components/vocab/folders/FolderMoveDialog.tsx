import { useState } from 'react'

import {
  Folder,
  FolderInput
} from 'lucide-react'

import type {
  FolderNode
} from '../../../types/folder'

import {
  getFolderPath,
  canMoveFolder
} from '../../../utils/folderUtils'

import FolderDialog from './FolderDialog'
import FolderPicker from './FolderPicker'

interface FolderMoveDialogProps {
  nodes: FolderNode[]
  folder: FolderNode
  onMove: (
    folderId: string,
    parentId: string
  ) => boolean
  onClose: () => void
}

function normalizeName(name: string): string {
  return name
    .normalize('NFKC')
    .trim()
    .toLowerCase()
}

export default function FolderMoveDialog({
  nodes,
  folder,
  onMove,
  onClose
}: FolderMoveDialogProps) {

  const [destinationId, setDestinationId] =
    useState<string | null>(folder.parentId)

  const [error, setError] = useState('')

  const currentPath =
    getFolderPath(nodes, folder.id)

  const disabledIds = nodes
    .filter(node =>
      !canMoveFolder(
        nodes,
        folder.id,
        node.id
      )
    )
    .map(node => node.id)

  const sameLocation =
    destinationId === folder.parentId

  const duplicateName = nodes.some(node =>
    node.parentId === destinationId &&
    node.id !== folder.id &&
    normalizeName(node.name) ===
      normalizeName(folder.name)
  )

  const validDestination =
    destinationId !== null &&
    canMoveFolder(
      nodes,
      folder.id,
      destinationId
    ) &&
    !sameLocation &&
    !duplicateName

  const destinationPath = destinationId
    ? getFolderPath(nodes, destinationId)
    : ''

  function handleMove() {

    if (!destinationId || !validDestination) {
      setError('Choose a valid new destination.')
      return
    }

    if (onMove(folder.id, destinationId)) {
      onClose()
    } else {
      setError(
        'Unable to move this folder. Please try again.'
      )
    }
  }

  return (
    <FolderDialog
      title="Move folder"
      description="Choose a new location for this folder."
      onClose={onClose}
    >

      <div className="folder-dialog-content">

        <div className="folder-dialog-location">

          <span className="folder-dialog-label">
            Moving folder
          </span>

          <div className="folder-dialog-location-row">
            <Folder size={18} />
            <strong>{folder.name}</strong>
          </div>

          <small>{currentPath}</small>

        </div>

        <div className="folder-dialog-field">

          <span>Destination folder</span>

          <FolderPicker
            nodes={nodes}
            selectedId={destinationId}
            disabledIds={disabledIds}
            onSelect={id => {
              setDestinationId(id)
              setError('')
            }}
          />

          <small className="folder-dialog-hint">
            A folder cannot be moved into itself
            or one of its subfolders.
          </small>

        </div>

        {sameLocation && (
          <small className="folder-dialog-hint">
            This is the current location.
            Select a different destination.
          </small>
        )}

        {duplicateName && (
          <div
            className="folder-dialog-error"
            role="alert"
          >
            A folder with the same name already
            exists in this destination.
          </div>
        )}

        {validDestination && (
          <div className="folder-dialog-preview">

            <span className="folder-dialog-label">
              New location
            </span>

            <div>
              {destinationPath} / {folder.name}
            </div>

          </div>
        )}

        <small className="folder-dialog-hint">
          All subfolders, vocabulary memberships,
          and flashcard progress will be preserved.
        </small>

        {error && (
          <div
            className="folder-dialog-error"
            role="alert"
          >
            {error}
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
          type="button"
          className="primary-button"
          disabled={!validDestination}
          onClick={handleMove}
        >
          <FolderInput size={16} />
          Move folder
        </button>

      </footer>

    </FolderDialog>
  )
}