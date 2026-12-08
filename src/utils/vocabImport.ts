
import type {
  VocabularyInput,
  VocabularyWord
} from '../types/vocab'

import type {
  ImportDelimiter,
  ImportField,
  ImportColumnMapping,
  ImportParseOptions,
  ParsedImportDocument,
  ParsedImportRow,
  ImportIssue,
  ValidatedImportRow,
  ImportValidationResult
} from '../types/vocabImport'

import {
  IMPORT_FIELDS,
  createEmptyColumnMapping
} from '../types/vocabImport'

import {
  formatPartsOfSpeech
} from '../data/partsOfSpeech'

import type {
  PartOfSpeech
} from '../data/partsOfSpeech'

import {
  parseFurigana,
  getPlainReading
} from './furigana'


// ========================================
// Import limits
// ========================================

export const MAX_IMPORT_ROWS = 10000

export const MAX_IMPORT_CHARACTERS = 2000000


// ========================================
// Header aliases
// ========================================

const HEADER_ALIASES: Record<
  ImportField,
  string[]
> = {

  japanese: [
    'japanese',
    'japanese word',
    'word',
    'term',
    'vocabulary',
    'kanji',
    '日本語',
    '単語'
  ],

  furigana: [
    'furigana',
    'reading',
    'kana',
    'pronunciation',
    'ふりがな',
    '振り仮名',
    '読み方'
  ],

  meaning: [
    'meaning',
    'english',
    'english meaning',
    'definition',
    'translation',
    'gloss',
    '意味',
    '英語'
  ],

  partOfSpeech: [
    'part of speech',
    'parts of speech',
    'partofspeech',
    'partsofspeech',
    'pos',
    'word type',
    'category',
    '品詞'
  ]

}


// ========================================
// Normalize text for comparison
// ========================================

function normalizeText(
  value: string
): string {

  return value
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')

}


// ========================================
// Normalize header names
// ========================================

function normalizeHeader(
  value: string
): string {

  return normalizeText(value)
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')

}


// ========================================
// Identify an import field from a header
// ========================================

function getHeaderField(
  value: string
): ImportField | null {

  const normalized =
    normalizeHeader(value)

  return IMPORT_FIELDS.find(field =>

    HEADER_ALIASES[field].includes(
      normalized
    )

  ) ?? null

}


// ========================================
// Parse delimited text
// ========================================

// Supports:
//
// - Commas or tabs
// - Quoted fields
// - Escaped quotation marks
// - Quoted multiline fields
// - Windows and Unix line endings
// - Empty fields
// - Blank lines
// - UTF-8 byte order marks

function parseDelimitedText(

  text: string,

  delimiter: ImportDelimiter

): ParsedImportRow[] {

  const source = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')

  const rows: ParsedImportRow[] = []

  let cells: string[] = []

  let cell = ''

  let inQuotes = false

  let closedQuote = false

  let lineNumber = 1

  let rowNumber = 1


  // ========================================
  // Complete the current cell
  // ========================================

  function finishCell() {

    cells.push(cell.trim())

    cell = ''

    closedQuote = false

  }


  // ========================================
  // Complete the current row
  // ========================================

  function finishRow() {

    finishCell()

    if (cells.some(value => value !== '')) {

      rows.push({

        rowNumber,

        cells

      })

      if (rows.length > MAX_IMPORT_ROWS + 1) {

        throw new Error(
          'The import contains too many rows.'
        )

      }

    }

    cells = []

  }


  // ========================================
  // Process each character
  // ========================================

  for (
    let index = 0;
    index < source.length;
    index++
  ) {

    const character = source[index]


    // ========================================
    // Inside a quoted field
    // ========================================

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

        if (character === '\n') {

          lineNumber++

        }

      }

      continue

    }


    // ========================================
    // Delimiter
    // ========================================

    if (character === delimiter) {

      finishCell()

      continue

    }


    // ========================================
    // End of row
    // ========================================

    if (character === '\n') {

      finishRow()

      lineNumber++

      rowNumber = lineNumber

      continue

    }


    // ========================================
    // After a closing quote
    // ========================================

    if (closedQuote) {

      if (character === ' ') {

        continue

      }

      throw new Error(

        `Unexpected character after a quoted ` +

        `field on line ${lineNumber}.`

      )

    }


    // ========================================
    // Opening quotation mark
    // ========================================

    if (character === '"') {

      if (cell.trim() === '') {

        cell = ''

        inQuotes = true

      } else {

        // Preserve quotation marks occurring
        // naturally within unquoted text.

        cell += character

      }

      continue

    }


    // ========================================
    // Regular character
    // ========================================

    cell += character

  }


  // ========================================
  // Validate quotation state
  // ========================================

  if (inQuotes) {

    throw new Error(

      `Unclosed quotation mark in the row ` +

      `starting on line ${rowNumber}.`

    )

  }


  // ========================================
  // Complete the final row
  // ========================================

  if (
    cell.length > 0 ||
    cells.length > 0 ||
    closedQuote
  ) {

    finishRow()

  }

  return rows

}


// ========================================
// Detect delimiter
// ========================================

// Compare candidate delimiters using
// consistency across parsed rows.
//
// Prefer tabs when both formats are
// equally plausible.

function detectDelimiter(
  text: string
): ImportDelimiter {

  const candidates: ImportDelimiter[] = [
    '\t',
    ','
  ]

  let bestDelimiter: ImportDelimiter = '\t'

  let bestScore = -1

  let parsedCandidate = false

  for (const delimiter of candidates) {

    try {

      const rows =
        parseDelimitedText(
          text,
          delimiter
        ).slice(0, 30)

      parsedCandidate = true

      if (rows.length === 0) {

        continue

      }

      const frequencies =
        new Map<number, number>()

      for (const row of rows) {

        const count = row.cells.length

        if (count > 1) {

          frequencies.set(

            count,

            (frequencies.get(count) ?? 0) + 1

          )

        }

      }

      const consistentRows = Math.max(
        0,
        ...frequencies.values()
      )

      const recognizedHeaders =
        new Set(

          rows[0].cells

            .map(getHeaderField)

            .filter(field => field !== null)

        ).size

      const consistency =
        consistentRows / rows.length

      const score =

        recognizedHeaders * 10 +

        consistency * 5 +

        consistentRows * 0.01

      if (score > bestScore) {

        bestScore = score

        bestDelimiter = delimiter

      }

    } catch {

      // This delimiter could not parse
      // the document successfully.

    }

  }

  if (!parsedCandidate) {

    throw new Error(

      'Unable to parse the vocabulary list. ' +

      'Check quotation marks and delimiters.'

    )

  }

  return bestDelimiter

}


// ========================================
// Detect whether a header row exists
// ========================================

function detectHeader(
  cells: string[]
): boolean {

  const recognized = new Set(

    cells

      .map(getHeaderField)

      .filter(field => field !== null)

  )

  return (

    recognized.has('japanese') &&

    recognized.has('meaning')

  )

}


// ========================================
// Parse a complete import document
// ========================================

export function parseImportText(

  text: string,

  options: ImportParseOptions = {}

): ParsedImportDocument {

  if (text.length > MAX_IMPORT_CHARACTERS) {

    throw new Error(

      'The import text is too large.'

    )

  }

  if (!text.trim()) {

    throw new Error(

      'Provide a vocabulary list before importing.'

    )

  }


  // ========================================
  // Determine delimiter
  // ========================================

  const delimiter =
    !options.delimiter ||
    options.delimiter === 'auto'

      ? detectDelimiter(text)

      : options.delimiter


  // ========================================
  // Parse all rows
  // ========================================

  const parsedRows =
    parseDelimitedText(
      text,
      delimiter
    )

  if (parsedRows.length === 0) {

    throw new Error(

      'No vocabulary rows were found.'

    )

  }


  // ========================================
  // Determine header presence
  // ========================================

  const hasHeader =
    options.hasHeader === undefined ||
    options.hasHeader === 'auto'

      ? detectHeader(
          parsedRows[0].cells
        )

      : options.hasHeader


  // ========================================
  // Separate headers and vocabulary rows
  // ========================================

  const rows = hasHeader

    ? parsedRows.slice(1)

    : parsedRows

  if (rows.length > MAX_IMPORT_ROWS) {

    throw new Error(

      `A maximum of ${MAX_IMPORT_ROWS} ` +

      'vocabulary entries may be imported at once.'

    )

  }


  // ========================================
  // Determine document width
  // ========================================

  const columnCount = parsedRows[0].cells.length

  const sourceHeaders = hasHeader

    ? parsedRows[0].cells

    : []

  const headers = Array.from(

    { length: columnCount },

    (_, index) =>

      sourceHeaders[index] ||

      `Column ${index + 1}`

  )


  return {

    delimiter,

    hasHeader,

    headers,

    rows,

    columnCount

  }

}


// ========================================
// Suggest a column mapping
// ========================================

export function suggestColumnMapping(

  document: ParsedImportDocument

): ImportColumnMapping {

  const mapping =
    createEmptyColumnMapping()


  // ========================================
  // Match columns using recognized headers
  // ========================================

  if (document.hasHeader) {

    document.headers.forEach(

      (header, index) => {

        const field =
          getHeaderField(header)

        if (

          field &&

          mapping[field] === null

        ) {

          mapping[field] = index

        }

      }

    )

    return mapping

  }


  // ========================================
  // Headerless two-column format
  // ========================================

  if (document.columnCount === 2) {

    mapping.japanese = 0

    mapping.meaning = 1

  }


  // ========================================
  // Headerless three-column format
  // ========================================

  if (document.columnCount === 3) {

    mapping.japanese = 0

    mapping.furigana = 1

    mapping.meaning = 2

  }


  // ========================================
  // Headerless four-column format
  // ========================================

  if (document.columnCount === 4) {

    mapping.japanese = 0

    mapping.furigana = 1

    mapping.meaning = 2

    mapping.partOfSpeech = 3

  }

  return mapping

}


// ========================================
// Validate column mappings
// ========================================

export function validateColumnMapping(

  mapping: ImportColumnMapping,

  columnCount: number

): string[] {

  const errors: string[] = []

  if (mapping.japanese === null) {

    errors.push(

      'Map a column to Japanese.'

    )

  }

  if (mapping.meaning === null) {

    errors.push(

      'Map a column to English meaning.'

    )

  }

  const mappedColumns =

    IMPORT_FIELDS

      .map(field => mapping[field])

      .filter(

        (column): column is number =>

          column !== null

      )

  if (

    mappedColumns.some(column =>

      !Number.isInteger(column) ||

      column < 0 ||

      column >= columnCount

    )

  ) {

    errors.push(

      'One or more column mappings are invalid.'

    )

  }

  if (

    new Set(mappedColumns).size !==

    mappedColumns.length

  ) {

    errors.push(

      'Each source column may only be mapped once.'

    )

  }

  return errors

}


// ========================================
// Read a mapped field
// ========================================

function readField(

  row: ParsedImportRow,

  column: number | null

): string {

  if (column === null) {

    return ''

  }

  return row.cells[column]?.trim() ?? ''

}


// ========================================
// Normalize imported parts of speech
// ========================================

// Use an explicit alias dictionary so
// unknown categories are not silently
// converted to Other.

const POS_ALIASES: Record<
  string,
  PartOfSpeech
> = {

  'noun': 'Noun',
  'nouns': 'Noun',
  'n': 'Noun',
  'n.': 'Noun',
  '名詞': 'Noun',

  'adjective': 'Adjective',
  'adjectives': 'Adjective',
  'adj': 'Adjective',
  'adj.': 'Adjective',
  'i-adjective': 'Adjective',
  'na-adjective': 'Adjective',
  'い-adjective': 'Adjective',
  'な-adjective': 'Adjective',
  '形容詞': 'Adjective',
  '形容動詞': 'Adjective',

  'verb': 'Verb',
  'verbs': 'Verb',
  'v': 'Verb',
  'v.': 'Verb',
  'godan verb': 'Verb',
  'ichidan verb': 'Verb',
  'irregular verb': 'Verb',
  '動詞': 'Verb',

  'adverb': 'Adverb',
  'adverbs': 'Adverb',
  'adv': 'Adverb',
  'adv.': 'Adverb',
  '副詞': 'Adverb',

  'expression': 'Expression',
  'expressions': 'Expression',
  'expr': 'Expression',
  'phrase': 'Expression',
  '表現': 'Expression',

  'other': 'Other',
  'その他': 'Other'

}


// ========================================
// Parse imported part-of-speech values
// ========================================

function parseImportedPartsOfSpeech(

  value: string

): {

  formatted: string

  unknown: string[]

} {

  const parts = new Set<PartOfSpeech>()

  const unknown = new Set<string>()

  for (const token of value

    .split(/[,;|/、]+/)

    .map(part => part.trim())

    .filter(Boolean)

  ) {

    const normalized =
      normalizeText(token)

    if (

      Object.prototype.hasOwnProperty.call(

        POS_ALIASES,

        normalized

      )

    ) {

      parts.add(
        POS_ALIASES[normalized]
      )

    } else {

      unknown.add(token)

    }

  }

  return {

    formatted: formatPartsOfSpeech(
      [...parts]
    ),

    unknown: [...unknown]

  }

}


// ========================================
// Normalize imported Furigana
// ========================================

function normalizeImportedFurigana(

  japanese: string,

  reading: string

): string {

  if (!reading) {

    return ''

  }

  // Preserve valid bracket notation.

  if (

    parseFurigana(
      japanese,
      reading
    )

  ) {

    return reading

  }

  // Try wrapping a plain reading.
  // Useful for words entirely in kanji.

  if (!/[[\]]/.test(reading)) {

    const bracketed = `[${reading}]`

    if (

      parseFurigana(
        japanese,
        bracketed
      )

    ) {

      return bracketed

    }

  }

  // Keep invalid readings for the preview.
  // Validation will report the problem.

  return reading

}


// ========================================
// Duplicate comparison
// ========================================

type DuplicateFields = Pick<

  VocabularyInput,

  'japanese' | 'meaning' | 'furigana'

>

function getDuplicateKey(

  input: DuplicateFields

): string {

  return JSON.stringify([

    normalizeText(input.japanese),

    normalizeText(input.meaning)

  ])

}

function getNormalizedReading(

  input: DuplicateFields

): string {

  return normalizeText(

    getPlainReading(input.furigana)

  )

}

function isDuplicateReading(

  reading: string,

  existingReadings: Set<string>

): boolean {

  return (

    existingReadings.has(reading) ||

    existingReadings.has('') ||

    (

      reading === '' &&

      existingReadings.size > 0

    )

  )

}

function addToDuplicateIndex(

  index: Map<string, Set<string>>,

  input: DuplicateFields

): void {

  const key =
    getDuplicateKey(input)

  const readings =
    index.get(key) ?? new Set<string>()

  readings.add(

    getNormalizedReading(input)

  )

  index.set(key, readings)

}


// ========================================
// Validate import rows
// ========================================

export function validateImport(

  document: ParsedImportDocument,

  mapping: ImportColumnMapping,

  existingWords: VocabularyWord[]

): ImportValidationResult {

  const mappingErrors =
    validateColumnMapping(

      mapping,

      document.columnCount

    )

  if (mappingErrors.length > 0) {

    throw new Error(

      mappingErrors.join(' ')

    )

  }


  // ========================================
  // Build duplicate indexes
  // ========================================

  const existingIndex =
    new Map<string, Set<string>>()

  const importIndex =
    new Map<string, Set<string>>()

  existingWords.forEach(word =>

    addToDuplicateIndex(
      existingIndex,
      word
    )

  )

  const expectedColumnCount =

    document.hasHeader

      ? document.headers.length

      : document.rows[0]?.cells.length ?? 0


  // ========================================
  // Process vocabulary rows
  // ========================================

  const rows: ValidatedImportRow[] =

    document.rows.map(row => {

      const issues: ImportIssue[] = []

      const japanese =
        readField(
          row,
          mapping.japanese
        )

      const meaning =
        readField(
          row,
          mapping.meaning
        )

      const furigana =
        normalizeImportedFurigana(

          japanese,

          readField(
            row,
            mapping.furigana
          )

        )

      const importedParts =
        parseImportedPartsOfSpeech(

          readField(
            row,
            mapping.partOfSpeech
          )

        )


      // ========================================
      // Construct vocabulary input
      // ========================================

      const input: VocabularyInput = {

        japanese,

        furigana,

        meaning,

        partOfSpeech:
          importedParts.formatted,

        course: '',

        lesson: ''

      }


      // ========================================
      // Validate required Japanese field
      // ========================================

      if (!japanese) {

        issues.push({

          code: 'missing-japanese',

          message:
            'Japanese is required.',

          severity: 'error'

        })

      }


      // ========================================
      // Validate required meaning
      // ========================================

      if (!meaning) {

        issues.push({

          code: 'missing-meaning',

          message:
            'English meaning is required.',

          severity: 'error'

        })

      }


      // ========================================
      // Validate optional Furigana
      // ========================================

      if (

        japanese &&

        furigana &&

        !parseFurigana(

          japanese,

          furigana

        )

      ) {

        issues.push({

          code: 'invalid-furigana',

          message:

            'Furigana does not match the ' +

            'Japanese word.',

          severity: 'error'

        })

      }


      // ========================================
      // Validate parts of speech
      // ========================================

      if (importedParts.unknown.length > 0) {

        issues.push({

          code: 'unknown-part-of-speech',

          message:

            'Unknown part of speech: ' +

            importedParts.unknown.join(', '),

          severity: 'error'

        })

      }


      // ========================================
      // Check inconsistent column counts
      // ========================================

      if (

        row.cells.length !==

        expectedColumnCount

      ) {

        issues.push({

          code: 'column-count-mismatch',

          message:

            `Expected ${expectedColumnCount} ` +

            `columns but found ${row.cells.length}.`,

          severity: 'error'

        })

      }


      // ========================================
      // Check for duplicate vocabulary
      // ========================================

      const key =
        getDuplicateKey(input)

      const reading =
        getNormalizedReading(input)

      const existingReadings =
        existingIndex.get(key)

      const importedReadings =
        importIndex.get(key)

      let duplicate = false

      if (

        japanese &&

        meaning &&

        existingReadings &&

        isDuplicateReading(

          reading,

          existingReadings

        )

      ) {

        duplicate = true

        issues.push({

          code: 'existing-duplicate',

          message:

            'This vocabulary already exists ' +

            'in your library.',

          severity: 'warning'

        })

      } else if (

        japanese &&

        meaning &&

        importedReadings &&

        isDuplicateReading(

          reading,

          importedReadings

        )

      ) {

        duplicate = true

        issues.push({

          code: 'import-duplicate',

          message:

            'This vocabulary appears more ' +

            'than once in the import.',

          severity: 'warning'

        })

      }


      // ========================================
      // Determine row status
      // ========================================

      const hasError =
        issues.some(

          issue => issue.severity === 'error'

        )

      const status = hasError

        ? 'invalid'

        : duplicate

          ? 'duplicate'

          : 'valid'


      // Only valid, importable rows are
      // included in the new duplicate index.

      if (status === 'valid') {

        addToDuplicateIndex(

          importIndex,

          input

        )

      }

      return {

        rowNumber: row.rowNumber,

        input,

        status,

        issues

      }

    })


  // ========================================
  // Calculate import summary
  // ========================================

  return {

    rows,

    summary: {

      total: rows.length,

      valid: rows.filter(

        row => row.status === 'valid'

      ).length,

      duplicate: rows.filter(

        row => row.status === 'duplicate'

      ).length,

      invalid: rows.filter(

        row => row.status === 'invalid'

      ).length,

      warningRows: rows.filter(

        row => row.issues.some(

          issue => issue.severity === 'warning'

        )

      ).length

    }

  }

}


// ========================================
// Extract importable vocabulary
// ========================================

export function getImportableVocabulary(

  result: ImportValidationResult

): VocabularyInput[] {

  return result.rows

    .filter(row => row.status === 'valid')

    .map(row => row.input)

}
