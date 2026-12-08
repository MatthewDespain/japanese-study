
import {
  Folder,
  X
} from 'lucide-react'

import {
  CUSTOM_CONTENT_FOLDER_ID
} from '../../../types/folder'

import type {
  FolderNode
} from '../../../types/folder'

import type {
  VocabularyFolderAssignment
} from '../../../types/folderAssignment'

import {
  createEmptyAssignment
} from '../../../types/folderAssignment'

import {
  getFolderPath
} from '../../../utils/folderUtils'

import FolderPicker from './FolderPicker'


// ========================================
// Component properties
// ========================================

interface VocabularyFolderPickerProps {

  nodes: FolderNode[]

  value: VocabularyFolderAssignment

  onChange: (
    assignment: VocabularyFolderAssignment
  ) => void

}


// ========================================
// Vocabulary folder picker
// ========================================

export default function VocabularyFolderPicker({

  nodes,
  value,
  onChange

}: VocabularyFolderPickerProps) {


  // ========================================
  // Validate current academic assignment
  // ========================================

  const academicFolder =
    nodes.find(node =>
      node.id === value.academicFolderId &&
      node.type === 'lesson'
    )

  const academicFolderId =
    academicFolder?.id ?? null


  // ========================================
  // Validate current custom assignments
  // ========================================

  const customFolderIds = [
    ...new Set(
      value.customFolderIds.filter(id =>
        nodes.some(node =>
          node.id === id &&
          node.type === 'custom'
        )
      )
    )
  ]


  // ========================================
  // Assignment summary
  // ========================================

  const selectedIds = [

    ...(academicFolderId
      ? [academicFolderId]
      : []),

    ...customFolderIds

  ]

  const usingDefaultLocation =
    selectedIds.length === 0

  const destinationIds =
    usingDefaultLocation

      ? [CUSTOM_CONTENT_FOLDER_ID]

      : selectedIds


  // ========================================
  // Handle folder selection
  // ========================================

  function handleSelect(
    folderId: string
  ) {

    const folder = nodes.find(
      node => node.id === folderId
    )

    if (!folder) {
      return
    }


    // ========================================
    // Academic lesson selection
    // ========================================

    if (folder.type === 'lesson') {

      onChange({

        academicFolderId:
          academicFolderId === folderId
            ? null
            : folderId,

        customFolderIds

      })

      return
    }


    // ========================================
    // Custom folder selection
    // ========================================

    if (folder.type === 'custom') {

      const alreadySelected =
        customFolderIds.includes(folderId)

      const updatedCustomIds =
        alreadySelected

          ? customFolderIds.filter(
              id => id !== folderId
            )

          : [...customFolderIds, folderId]

      onChange({

        academicFolderId,

        customFolderIds:
          updatedCustomIds

      })
    }
  }


  // ========================================
  // Remove one assignment
  // ========================================

  function removeAssignment(
    folderId: string
  ) {

    onChange({

      academicFolderId:

        academicFolderId === folderId

          ? null

          : academicFolderId,

      customFolderIds:
        customFolderIds.filter(
          id => id !== folderId
        )

    })
  }


  // ========================================
  // Clear all assignments
  // ========================================

  function clearAssignments() {

    onChange(
      createEmptyAssignment()
    )
  }


  // ========================================
  // Render component
  // ========================================

  return (

    <section className="vocabulary-folder-assignment">


      {/* ========================================
          Assignment header
          ======================================== */}

      <div className="vocabulary-assignment-header">

        <span className="vocabulary-assignment-title">
          Folder assignments
        </span>

        <button
          type="button"
          className="assignment-clear-button"
          disabled={usingDefaultLocation}
          onClick={clearAssignments}
        >
          Clear all
        </button>

      </div>

      <small className="folder-dialog-hint">

        Choose the folder(s) where this vocabulary will appear.

      </small>


      {/* ========================================
          Unified folder picker
          ======================================== */}

      <FolderPicker
        nodes={nodes}

        mode="assignment"

        selectedId={
          academicFolderId
        }

        selectedCustomIds={
          customFolderIds
        }

        onSelect={
          handleSelect
        }

        label="Assign vocabulary to folders"
      />


      {/* ========================================
          Selected destination summary
          ======================================== */}

      <div className="vocabulary-assignment-summary">

        <div className="vocabulary-assignment-summary-header">

          <strong>

            Selected destinations
            {' '}
            ({destinationIds.length})

          </strong>

        </div>


        {destinationIds.map(id => (

          <div
            key={id}
            className="vocabulary-assignment-destination"
          >

            <Folder size={16} />

            <div className="vocabulary-assignment-path">

              <span>

                {getFolderPath(nodes, id)}

              </span>

              {usingDefaultLocation && (

                <small>
                  Default destination
                </small>

              )}

            </div>

            {!usingDefaultLocation && (

              <button
                type="button"
                className="assignment-remove-button"

                aria-label={
                  `Remove ${getFolderPath(nodes, id)} assignment`
                }

                onClick={() =>
                  removeAssignment(id)
                }
              >

                <X size={14} />

              </button>

            )}

          </div>

        ))}


        {usingDefaultLocation && (

          <small className="vocabulary-assignment-note">

            Words without folder assignment are
            placed directly in Custom Content.

          </small>

        )}

      </div>


      <small className="folder-dialog-hint">

        Assigning vocabulary to multiple folders
        does not create duplicate flashcards.

      </small>

    </section>

  )
}
