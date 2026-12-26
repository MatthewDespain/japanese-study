import { Folder, X } from 'lucide-react'
import { CUSTOM_CONTENT_FOLDER_ID } from '../types'
import type { FolderNode } from '../types'
import { getFolderPath } from '../tree'
import FolderPicker from './FolderPicker'

interface Props {
  nodes: FolderNode[]
  selectedIds: readonly string[]
  moduleName: string
  getSelectionKind: (node: FolderNode) => 'single' | 'multiple' | null
  handleSelect: (id: string) => void
  removeAssignment: (id: string) => void
}

/** Common folder-assignment presentation. Selection policies remain module-owned. */
export default function FolderAssignmentPanel({nodes, selectedIds, moduleName, getSelectionKind, handleSelect, removeAssignment}: Props) {
  const usingDefaultLocation = selectedIds.length === 0
  const destinationIds = usingDefaultLocation ? [CUSTOM_CONTENT_FOLDER_ID] : selectedIds
  return (

    <section className="vocabulary-folder-assignment">


      {/* ========================================
          Assignment header
          ======================================== */}

      <div className="vocabulary-assignment-header">

        <span className="vocabulary-assignment-title">
          Folder assignments
        </span>

      </div>

      <small className="folder-dialog-hint">

        {`Choose the folder(s) where this ${moduleName} will appear.`}

      </small>


      {/* ========================================
          Unified folder picker
          ======================================== */}

      <FolderPicker
        nodes={nodes}

        assignment={{
          selectedIds,
          getSelectionKind,
          defaultFolderId: CUSTOM_CONTENT_FOLDER_ID
        }}

        onSelect={
          handleSelect
        }

        label={`Assign ${moduleName} to folders`}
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

      </div>


      <small className="folder-dialog-hint">

        {`Assigning ${moduleName} to multiple folders does not create duplicate flashcards.`}

      </small>

    </section>

  )
}
