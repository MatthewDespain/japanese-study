import { useState } from 'react'

import {
  Folder,
  Trash2,
  TriangleAlert
} from 'lucide-react'

import type {
  FolderNode,
  FolderMembership
} from '../../../types/folder'

import type {
  VocabularyWord
} from '../../../types/vocab'

import {
  getDescendantIds,
  getFolderPath
} from '../../../utils/folderUtils'

import FolderDialog from './FolderDialog'

interface FolderDeleteDialogProps {
  nodes: FolderNode[]
  folder: FolderNode
  words: VocabularyWord[]
  memberships: FolderMembership[]
  onDelete: (folderId: string) => boolean
  onClose: () => void
}

export default function FolderDeleteDialog({
  nodes,
  folder,
  words,
  memberships,
  onDelete,
  onClose
}: FolderDeleteDialogProps) {

  const [error, setError] = useState('')

  const descendantIds = new Set(
    getDescendantIds(nodes, folder.id)
  )

  const subfolderCount =
    Math.max(0, descendantIds.size - 1)

  const wordIds = new Set(
    words.map(word => word.id)
  )

  const affectedWordIds = new Set(
    memberships
      .filter(membership =>
        descendantIds.has(membership.folderId) &&
        wordIds.has(membership.wordId)
      )
      .map(membership => membership.wordId)
  )

  const affectedWordCount =
    affectedWordIds.size

  function handleDelete() {

    if (onDelete(folder.id)) {
      onClose()
    } else {
      setError(
        'Unable to delete this folder. Please try again.'
      )
    }
  }

  return (
    <FolderDialog
      title="Delete folder"
      description="Review the changes before deleting this folder."
      onClose={onClose}
    >

      <div className="folder-dialog-content">

        <div className="folder-dialog-location">

          <span className="folder-dialog-label">
            Folder to delete
          </span>

          <div className="folder-dialog-location-row">
            <Folder size={18} />
            <strong>{folder.name}</strong>
          </div>

          <small>
            {getFolderPath(nodes, folder.id)}
          </small>

        </div>

        <div className="folder-delete-warning">

          <TriangleAlert size={21} />

          <div>
            <strong>
              This folder will be permanently removed.
            </strong>

            <p>
              Any subfolders inside it will also
              be deleted. This operation cannot
              be undone.
            </p>
          </div>

        </div>

        <div className="folder-delete-summary">

          <div>
            <strong>{subfolderCount}</strong>
            <span>Subfolders deleted</span>
          </div>

          <div>
            <strong>{affectedWordCount}</strong>
            <span>Vocabulary entries affected</span>
          </div>

        </div>

        <div className="folder-dialog-preview">

          <strong>
            Your vocabulary will be preserved.
          </strong>

          <p>
            Vocabulary entries retain their other
            folder assignments. Words without any
            remaining assignments will return to
            Custom Content.
          </p>

          <p>
            Flashcards and review history will
            not be deleted.
          </p>

        </div>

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
          autoFocus
          onClick={onClose}
        >
          Cancel
        </button>

        <button
          type="button"
          className="folder-danger-button"
          onClick={handleDelete}
        >
          <Trash2 size={16} />
          Delete folder
        </button>

      </footer>

    </FolderDialog>
  )
}