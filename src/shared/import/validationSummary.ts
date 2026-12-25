import type { ImportSummary, ImportValidationResult, ValidatedImportRow } from './types'

/** Shared counts over feature-validated rows. A row counts as a warning row
 * once even if it has several warnings, regardless of its final status. */
export function summarizeImportRows<Entry, Code extends string>(rows: readonly ValidatedImportRow<Entry, Code>[]): ImportSummary {
  const summary: ImportSummary = {total: rows.length, valid: 0, duplicate: 0, invalid: 0, warningRows: 0}
  for (const row of rows) {
    summary[row.status]++
    if (row.issues.some(issue => issue.severity === 'warning')) summary.warningRows++
  }
  return summary
}

export function getValidImportInputs<Entry, Code extends string>(result: ImportValidationResult<Entry, Code>): Entry[] {
  return result.rows.filter(row => row.status === 'valid').map(row => row.input)
}
