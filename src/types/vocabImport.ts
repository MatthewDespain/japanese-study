import type {
  VocabularyInput
} from './vocab'


// ========================================
// Supported delimiters
// ========================================

export type ImportDelimiter =
  | '\t'
  | ','


// ========================================
// Importable vocabulary fields
// ========================================

export const IMPORT_FIELDS = [
  'japanese',
  'furigana',
  'meaning',
  'partOfSpeech'
] as const

export type ImportField =
  typeof IMPORT_FIELDS[number]


// ========================================
// Column mapping
// ========================================

// Each number represents a zero-based
// column index.
//
// Null indicates an unmapped field.

export type ImportColumnMapping =
  Record<ImportField, number | null>


// ========================================
// Parsed document
// ========================================

export interface ParsedImportRow {

  rowNumber: number

  cells: string[]

}

export interface ParsedImportDocument {

  delimiter: ImportDelimiter

  hasHeader: boolean

  headers: string[]

  rows: ParsedImportRow[]

  columnCount: number

}


// ========================================
// Parser options
// ========================================

export interface ImportParseOptions {

  delimiter?: ImportDelimiter | 'auto'

  hasHeader?: boolean | 'auto'

}


// ========================================
// Import validation
// ========================================

export type ImportRowStatus =
  | 'valid'
  | 'duplicate'
  | 'invalid'

export interface ImportIssue {

  code:
    | 'missing-japanese'
    | 'missing-meaning'
    | 'invalid-furigana'
    | 'unknown-part-of-speech'
    | 'existing-duplicate'
    | 'import-duplicate'
    | 'column-count-mismatch'

  message: string

  severity: 'error' | 'warning'

}


// ========================================
// Validated vocabulary row
// ========================================

export interface ValidatedImportRow {

  rowNumber: number

  input: VocabularyInput

  status: ImportRowStatus

  issues: ImportIssue[]

}


// ========================================
// Import summary
// ========================================

export interface ImportSummary {

  total: number

  valid: number

  duplicate: number

  invalid: number

  warningRows: number

}


// ========================================
// Validation result
// ========================================

export interface ImportValidationResult {

  rows: ValidatedImportRow[]

  summary: ImportSummary

}


// ========================================
// Default column mapping
// ========================================

export function createEmptyColumnMapping():
  ImportColumnMapping {

  return {

    japanese: null,

    furigana: null,

    meaning: null,

    partOfSpeech: null

  }

}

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