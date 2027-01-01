import { MAX_IMPORT_CHARACTERS, MAX_IMPORT_ROWS } from './limits'
import type { ImportDelimiter, ImportParseOptions, ParsedImportDocument, ParsedImportRow } from './types'

interface ImportSourceProfile<Field extends string> {
  getHeaderField?: (header: string) => Field | null
  requiredHeaderFields?: readonly Field[]
  messages?: {
    emptyInput?: string
    emptyRows?: string
    rowLimit?: (limit: number) => string
    invalidDelimiters?: string
  }
}

// Keep physical line numbers for validation, including records that span several lines.
function parseDelimitedText(text: string, delimiter: ImportDelimiter, onRange?: (row: number, start: number, end: number) => void): ParsedImportRow[] {
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const rows: ParsedImportRow[] = []
  let cells: string[] = []
  let cell = ''
  let inQuotes = false
  let closedQuote = false
  let lineNumber = 1
  let rowNumber = 1
  let rowStart = 0

  function finishCell() {
    cells.push(cell.trim())
    cell = ''
    closedQuote = false
  }

  function finishRow(end: number) {
    finishCell()
    if (cells.some(value => value !== '')) {
      rows.push({ rowNumber, cells })
      onRange?.(rowNumber, rowStart, end)
      if (rows.length > MAX_IMPORT_ROWS + 1) throw new Error('The import contains too many rows.')
    }
    cells = []
  }

  for (let index = 0; index < source.length; index++) {
    const character = source[index]
    if (inQuotes) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          cell += '"'
          index++
        } else {
          inQuotes = false
          closedQuote = true
        }
      } else {
        cell += character
        if (character === '\n') lineNumber++
      }
    } else if (character === delimiter) {
      finishCell()
    } else if (character === '\n') {
      finishRow(index)
      rowStart = index + 1
      lineNumber++
      rowNumber = lineNumber
    } else if (closedQuote) {
      if (character !== ' ') throw new Error(`Unexpected character after a quoted field on line ${lineNumber}.`)
    } else if (character === '"' && cell.trim() === '') {
      cell = ''
      inQuotes = true
    } else {
      cell += character
    }
  }

  if (inQuotes) throw new Error(`Unclosed quotation mark in the row starting on line ${rowNumber}.`)
  if (cell.length > 0 || cells.length > 0 || closedQuote) finishRow(source.length)
  return rows
}

/** Offsets use the textarea's newline-normalized value, including any BOM. */
export function getImportSourceRowRange(text: string, delimiter: ImportDelimiter, rowNumber: number): { start: number; end: number } | null {
  const bom = text.startsWith('\uFEFF') ? 1 : 0
  let range: { start: number; end: number } | null = null
  parseDelimitedText(text, delimiter, (row, start, end) => {
    if (row === rowNumber) range = { start: start + bom, end: end + bom }
  })
  return range
}

function recognizedFields<Field extends string>(
  cells: readonly string[],
  getHeaderField?: (header: string) => Field | null
): Set<Field> {
  return new Set(getHeaderField ? cells.map(getHeaderField).filter(field => field !== null) : [])
}

function detectDelimiter<Field extends string>(text: string, profile: ImportSourceProfile<Field>): ImportDelimiter {
  const candidates: ImportDelimiter[] = ['\t', ',']
  let bestDelimiter: ImportDelimiter = '\t'
  let bestScore = -1
  let parsedCandidate = false

  // Tabs win a tie. A known header weighs more than consistency alone.
  for (const delimiter of candidates) {
    let rows: ParsedImportRow[]
    try {
      rows = parseDelimitedText(text, delimiter).slice(0, 30)
    } catch {
      continue
    }
    parsedCandidate = true
    if (!rows.length) continue

    const frequencies = new Map<number, number>()
    for (const row of rows) {
      const count = row.cells.length
      if (count > 1) frequencies.set(count, (frequencies.get(count) ?? 0) + 1)
    }
    const consistentRows = Math.max(0, ...frequencies.values())
    const knownHeaders = recognizedFields(rows[0].cells, profile.getHeaderField).size
    const score = knownHeaders * 10 + consistentRows / rows.length * 5 + consistentRows * 0.01
    if (score > bestScore) {
      bestScore = score
      bestDelimiter = delimiter
    }
  }
  if (!parsedCandidate) {
    throw new Error(profile.messages?.invalidDelimiters ?? 'Unable to parse the import source. Check quotation marks and delimiters.')
  }
  return bestDelimiter
}

export function parseImportDocument<Field extends string>(
  text: string,
  options: ImportParseOptions = {},
  profile: ImportSourceProfile<Field> = {}
): ParsedImportDocument {
  const { messages, requiredHeaderFields = [], getHeaderField } = profile
  if (text.length > MAX_IMPORT_CHARACTERS) throw new Error('The import text is too large.')
  if (!text.trim()) throw new Error(messages?.emptyInput ?? 'Provide a list before importing.')

  const delimiter = !options.delimiter || options.delimiter === 'auto' ? detectDelimiter(text, profile) : options.delimiter
  const parsedRows = parseDelimitedText(text, delimiter)
  const firstRow = parsedRows[0]
  if (!firstRow) throw new Error(messages?.emptyRows ?? 'No data rows were found.')

  let hasHeader = options.hasHeader === true
  if (typeof options.hasHeader !== 'boolean' && requiredHeaderFields.length > 0) {
    const knownHeaders = recognizedFields(firstRow.cells, getHeaderField)
    hasHeader = requiredHeaderFields.every(field => knownHeaders.has(field))
  }
  const rows = hasHeader ? parsedRows.slice(1) : parsedRows
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new Error(messages?.rowLimit?.(MAX_IMPORT_ROWS) ?? `A maximum of ${MAX_IMPORT_ROWS} entries may be imported at once.`)
  }
  const columnCount = firstRow.cells.length
  const headers = Array.from({ length: columnCount }, (_, index) =>
    (hasHeader && firstRow.cells[index]) || `Column ${index + 1}`)
  return { delimiter, hasHeader, headers, rows, columnCount }
}
