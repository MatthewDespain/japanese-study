
import type { FolderNode } from '../../../../shared/folders/types'

import type {
  VocabularyFolderAssignment
} from '../types/folderAssignment'

import FolderAssignmentPanel from '../../../../shared/folders/components/FolderAssignmentPanel'

function getAssignmentKind(node: FolderNode): 'single' | 'multiple' | null {
  if (node.type === 'lesson') return 'single'
  return node.type === 'custom' ? 'multiple' : null
}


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
  // Render component
  // ========================================

  return <FolderAssignmentPanel nodes={nodes} selectedIds={selectedIds} moduleName="vocabulary"
    getSelectionKind={getAssignmentKind} handleSelect={handleSelect} removeAssignment={removeAssignment}/>
}
