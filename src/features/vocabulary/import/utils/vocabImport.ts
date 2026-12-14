import type { VocabularyInput, VocabularyWord } from '../../types/vocab'
import type { ParsedImportDocument } from '../../../../shared/import/types'
import type { ImportColumnMapping, ImportIssue, ValidatedImportRow, ImportValidationResult } from '../types/vocabImport'
import { normalizeImportText, readMappedField } from '../../../../shared/import/columnMapping'
import { validateColumnMapping } from './vocabularyImportSource'
import { formatPartsOfSpeech } from '../../data/partsOfSpeech'
import type { PartOfSpeech } from '../../data/partsOfSpeech'
import { parseFurigana, getPlainReading } from '../../../../shared/japanese/furigana'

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
      normalizeImportText(token)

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

      const japanese =
        readMappedField(
          row,
          mapping.japanese
        )

      const meaning =
        readMappedField(
          row,
          mapping.meaning
        )

      const furigana =
        normalizeImportedFurigana(

          japanese,

          readMappedField(
            row,
            mapping.furigana
          )

        )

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
