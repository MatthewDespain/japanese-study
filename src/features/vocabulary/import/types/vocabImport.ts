import type { VocabularyInput } from '../../types/vocab'
import type {
  ColumnMapping, ImportIssue as SharedImportIssue,
  ValidatedImportRow as SharedValidatedImportRow, ImportValidationResult as SharedImportValidationResult
} from '../../../../shared/import/types'

export type ImportField = 'japanese' | 'furigana' | 'meaning' | 'partOfSpeech'
export type ImportColumnMapping = ColumnMapping<ImportField>

type VocabularyImportIssueCode =
  | 'missing-japanese'
  | 'missing-meaning'
  | 'invalid-furigana'
  | 'unknown-part-of-speech'
  | 'existing-duplicate'
  | 'import-duplicate'
  | 'column-count-mismatch'

export type ImportIssue = SharedImportIssue<VocabularyImportIssueCode>
export type ValidatedImportRow = SharedValidatedImportRow<VocabularyInput, VocabularyImportIssueCode>
export type ImportValidationResult = SharedImportValidationResult<VocabularyInput, VocabularyImportIssueCode>


// ========================================
// Prepared vocabulary entry
// ========================================

export interface PreparedImportWord {
  id: string
  input: VocabularyInput
}


// ========================================
// Completed import summary
// ========================================

export interface ImportDestination {
  folderId: string
  path: string
}

export interface BulkImportSummary {
  imported: number
  flashcardsCreated: number
  duplicatesSkipped: number
  invalidSkipped: number
  destinations: ImportDestination[]
}


// ========================================
// Bulk import operation result
// ========================================

export type BulkImportResult =
  | {
      success: true
      summary: BulkImportSummary
    }
  | {
      success: false
      error: string
      rollbackFailed?: boolean
    }