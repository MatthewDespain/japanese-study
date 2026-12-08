// ========================================
// Vocabulary folder assignment
// ========================================

export interface VocabularyFolderAssignment {

  // A vocabulary entry may belong to
  // one academic lesson.

  academicFolderId: string | null


  // A vocabulary entry may belong to
  // multiple custom folders.

  customFolderIds: string[]

}


// ========================================
// Default vocabulary assignment
// ========================================

export function createEmptyAssignment():
  VocabularyFolderAssignment {

  return {
    academicFolderId: null,
    customFolderIds: []
  }
}