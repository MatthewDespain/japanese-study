import { summarizeImportRows, getValidImportInputs } from '../../../../shared/import/validationSummary'
import type { VocabularyInput, VocabularyWord } from '../../types/vocab'
import type { ParsedImportDocument } from '../../../../shared/import/types'
import type { ImportColumnMapping, ImportIssue, ValidatedImportRow, ImportValidationResult } from '../types/vocabImport'
import { normalizeImportText, readMappedField } from '../../../../shared/import/columnMapping'
import { validateColumnMapping } from './vocabularyImportSource'
import { formatPartsOfSpeech, recognizePartOfSpeech } from '../../data/partsOfSpeech'
import type { PartOfSpeech } from '../../data/partsOfSpeech'
import { getPlainReading } from '../../../../shared/japanese/furigana'
import { parseVocabularyJapaneseInput } from '../../library/utils/vocabularyJapaneseInput'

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

    const part = recognizePartOfSpeech(token)
    if (part) parts.add(part)
    else unknown.add(token)

  }

  return {

    formatted: formatPartsOfSpeech(
      [...parts]
    ),

    unknown: [...unknown]

  }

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

    normalizeImportText(input.japanese),

    normalizeImportText(input.meaning)

  ])

}

function getNormalizedReading(

  input: DuplicateFields

): string {

  return normalizeImportText(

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

      const japaneseText = readMappedField(row, mapping.japanese)
      const parsedJapanese = parseVocabularyJapaneseInput(japaneseText)
      const japanese = parsedJapanese?.japanese ?? japaneseText

      const meaning =
        readMappedField(
          row,
          mapping.meaning
        )

      const furigana = parsedJapanese?.furigana ?? ''

      const importedParts =
        parseImportedPartsOfSpeech(

          readMappedField(
            row,
            mapping.partOfSpeech
          )

        )


      // ========================================
      // Construct vocabulary input
      // ========================================

      const notes = readMappedField(row, mapping.notes)
      const input: VocabularyInput = {

        ...(notes ? { notes } : {}),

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

      if (!parsedJapanese) {

        issues.push({

          code: 'invalid-furigana',

          message:

            'Invalid inline furigana. Use a format such as 楽[たの]しむ.',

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

        row.cells.length !== expectedColumnCount &&
        !(mapping.notes === expectedColumnCount - 1 && row.cells.length === expectedColumnCount - 1)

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

    summary: summarizeImportRows(rows)
  }

}


// ========================================
// Extract importable vocabulary
// ========================================

export function getImportableVocabulary(

  result: ImportValidationResult

): VocabularyInput[] {

  return getValidImportInputs(result)
}
