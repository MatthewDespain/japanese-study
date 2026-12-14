import { read, utils } from 'xlsx'
import { MAX_IMPORT_CHARACTERS, MAX_IMPORT_ROWS } from './limits'

const MAX_EXCEL_COLUMNS = 256

export function importExcelFile(
  buffer: ArrayBuffer,
  emptyMessage = 'The selected worksheet contains no import data.'
): string {
  const workbook = read(buffer, { type: 'array' })
  const name = workbook.SheetNames[0]
  if (!name) throw new Error('The workbook contains no worksheets.')

  const sheet = workbook.Sheets[name]
  const reference = sheet?.['!ref']
  if (!reference) throw new Error(emptyMessage)

  const range = utils.decode_range(reference)
  const rowCount = range.e.r - range.s.r + 1
  const columnCount = range.e.c - range.s.c + 1
  // The extra row leaves room for a header.
  if (rowCount > MAX_IMPORT_ROWS + 1) {
    throw new Error(`The worksheet exceeds the ${MAX_IMPORT_ROWS.toLocaleString()} row import limit.`)
  }
  if (columnCount > MAX_EXCEL_COLUMNS) throw new Error('The worksheet contains too many columns.')

  const text = utils.sheet_to_csv(sheet, { FS: '\t', RS: '\n', blankrows: false, strip: false })
  if (!text.trim()) throw new Error(emptyMessage)
  if (text.length > MAX_IMPORT_CHARACTERS) throw new Error('The selected worksheet contains too much text.')
  if (text.includes('\u0000')) throw new Error('The worksheet contains unsupported characters.')
  return text
}
