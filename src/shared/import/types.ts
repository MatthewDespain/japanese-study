export type ImportDelimiter = '\t' | ','

export interface ImportParseOptions {
  delimiter?: ImportDelimiter | 'auto'
  hasHeader?: boolean | 'auto'
}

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

export interface ImportFieldDefinition<Field extends string> {
  id: Field
  label: string
  required: boolean
  aliases: readonly string[]
}

// Source columns are zero-based. Null means the field is unmapped.
export type ColumnMapping<Field extends string> = Record<Field, number | null>

export type ImportRowStatus = 'valid' | 'duplicate' | 'invalid'

export interface ImportIssue<Code extends string = string> {
  code: Code
  message: string
  severity: 'error' | 'warning'
}

export interface ValidatedImportRow<Entry, Code extends string = string> {
  rowNumber: number
  input: Entry
  status: ImportRowStatus
  issues: ImportIssue<Code>[]
}

export interface ImportSummary {
  total: number
  valid: number
  duplicate: number
  invalid: number
  warningRows: number
}

export interface ImportValidationResult<Entry, Code extends string = string> {
  rows: ValidatedImportRow<Entry, Code>[]
  summary: ImportSummary
}
