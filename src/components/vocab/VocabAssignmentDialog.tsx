import { useState } from 'react'

import { FolderInput } from 'lucide-react'

import type {
  VocabularyWord
} from '../../types/vocab'

import type {
  FolderNode
} from '../../types/folder'

import type {
  VocabularyFolderAssignment
} from '../../types/folderAssignment'

import {
  normalizeAssignment
} from '../../utils/folderAssignmentUtils'

import FolderDialog from './folders/FolderDialog'

import VocabularyFolderPicker from
  './folders/VocabularyFolderPicker'

import FuriganaText from './FuriganaText'


// ========================================
// Component properties
// ========================================

interface VocabAssignmentDialogProps {

  word: VocabularyWord

  nodes: FolderNode[]

  initialAssignment: VocabularyFolderAssignment

  onSave: (
    assignment: VocabularyFolderAssignment
  ) => string | null

  onClose: () => void

}


// ========================================
// Vocabulary assignment dialog
// ========================================

export default function VocabAssignmentDialog({

  word,
  nodes,
  initialAssignment,
  onSave,
  onClose

}: VocabAssignmentDialogProps) {

  const [assignment, setAssignment] =
    useState<VocabularyFolderAssignment>(() =>
      normalizeAssignment(
        initialAssignment,
        nodes
      )
    )

  const [error, setError] =
    useState('')


  // ========================================
  // Save assignments
  // ========================================

  function handleSave() {

    const validAssignment =
      normalizeAssignment(
        assignment,
        nodes
      )

    const saveError =
      onSave(validAssignment)

    if (saveError === null) {

      onClose()

    } else {

      setError(saveError)
    }
  }


  // ========================================
  // Render dialog
  // ========================================

  return (

    <FolderDialog
      title="Organize vocabulary"
      description="Choose where this vocabulary should appear."
      onClose={onClose}
    >

      <div className="folder-dialog-content">


        {/* Vocabulary preview */}

        <div className="vocab-assignment-word">

          <div className="vocab-assignment-japanese">

            <FuriganaText
              japanese={word.japanese}
              furigana={word.furigana}
            />

          </div>

          <span>
            {word.meaning}
          </span>

          <small>
            {word.partOfSpeech}
          </small>

        </div>


        {/* Folder picker */}

        <VocabularyFolderPicker
          nodes={nodes}
          value={assignment}

          onChange={nextAssignment => {

            setAssignment(nextAssignment)

            setError('')
          }}
        />


        {/* Save errors */}

        {error && (

          <div
            className="folder-dialog-error"
            role="alert"
          >
            {error}
          </div>

        )}


        <small className="folder-dialog-hint">

          Changing folder assignments will
          not reset flashcard progress or
          review history.

        </small>

      </div>


      {/* Dialog actions */}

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
          onClick={handleSave}
        >
          <FolderInput size={16} />
          Save assignments
        </button>

      </footer>

    </FolderDialog>

  )
}