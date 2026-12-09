import {
  read,
  utils,
  type WorkBook
} from 'xlsx'

import {
  MAX_IMPORT_CHARACTERS,
  MAX_IMPORT_ROWS
} from './vocabImport'

const MAX_EXCEL_COLUMNS = 256

// Read an Excel workbook.

export function readExcelWorkbook(
  buffer: ArrayBuffer
): WorkBook {
  const workbook = read(buffer, {
    type: 'array'
  })

  if (workbook.SheetNames.length === 0) {
    throw new Error(
      'The workbook contains no worksheets.'
    )
  }

  return workbook
}

// Convert a worksheet into importable TSV text.

export function convertWorksheetToTSV(
  workbook: WorkBook,
  sheetName: string
): string {
  const worksheet = workbook.Sheets[sheetName]

  if (!worksheet || !worksheet['!ref']) {
    throw new Error(
      'The selected worksheet contains no vocabulary data.'
    )
  }

  const range = utils.decode_range(
    worksheet['!ref']
  )

  const rowCount = range.e.r - range.s.r + 1
  const columnCount = range.e.c - range.s.c + 1

  // Allow one additional row for a possible header.

  if (rowCount > MAX_IMPORT_ROWS + 1) {
    throw new Error(
      `The worksheet exceeds the ${MAX_IMPORT_ROWS.toLocaleString()} row import limit.`
    )
  }

  if (columnCount > MAX_EXCEL_COLUMNS) {
    throw new Error(
      'The worksheet contains too many columns.'
    )
  }

  const text = utils.sheet_to_csv(worksheet, {
    FS: '\t',
    RS: '\n',
    blankrows: false,
    strip: false
  })

  if (!text.trim()) {
    throw new Error(
      'The selected worksheet contains no vocabulary data.'
    )
  }

  if (text.length > MAX_IMPORT_CHARACTERS) {
    throw new Error(
      'The selected worksheet contains too much text.'
    )
  }

  if (text.includes('\u0000')) {
    throw new Error(
      'The worksheet contains unsupported characters.'
    )
  }

  return text
}

export function importExcelFile(
  buffer: ArrayBuffer
): string {
  const workbook = readExcelWorkbook(buffer)

  const firstSheet = workbook.SheetNames[0]

  if (!firstSheet) {
    throw new Error(
      'The workbook contains no worksheets.'
    )
  }

  return convertWorksheetToTSV(
    workbook,
    firstSheet
  )
}