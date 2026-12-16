
import type {
  VocabularyWord
} from '../../types/vocab'

import { parseImportText, suggestColumnMapping, validateColumnMapping } from '../utils/vocabularyImportSource'
import { validateImport, getImportableVocabulary } from '../utils/vocabImport'


// ========================================
// Import foundation tests
// ========================================

export function runVocabImportTests() {

  let passed = 0

  let failed = 0


  // ========================================
  // Test assertion
  // ========================================

  function assert(

    description: string,

    condition: boolean

  ) {

    if (condition) {

      passed++

      console.log(
        `✅ ${description}`
      )

    } else {

      failed++

      console.error(
        `❌ ${description}`
      )

    }

  }


  // ========================================
  // Expected error assertion
  // ========================================

  function assertThrows(

    description: string,

    callback: () => unknown

  ) {

    let threw = false

    try {

      callback()

    } catch {

      threw = true

    }

    assert(description, threw)

  }


  // ========================================
  // Parse and validate a vocabulary list
  // ========================================

  function process(

    text: string,

    existingWords: VocabularyWord[] = []

  ) {

    const document =
      parseImportText(text)

    const mapping =
      suggestColumnMapping(document)

    return validateImport(

      document,

      mapping,

      existingWords

    )

  }


  console.group(
    'Vocabulary import foundation tests'
  )


  // ========================================
  // Test group 1 — TSV parsing
  // ========================================

  console.group('1. TSV parsing')

  const tsv = [

    'Japanese\tFurigana\tMeaning\tPart of Speech',

    '地理\t[ちり]\tGeography\tNoun',

    '勉強\t[べんきょう]\tStudy; to study\tNoun, Verb'

  ].join('\n')

  const tsvDocument =
    parseImportText(tsv)

  assert(
    'Detects TSV delimiter',
    tsvDocument.delimiter === '\t'
  )

  assert(
    'Detects header row',
    tsvDocument.hasHeader
  )

  assert(
    'Parses two vocabulary rows',
    tsvDocument.rows.length === 2
  )

  assert(
    'Parses four columns',
    tsvDocument.columnCount === 4
  )

  assert(

    'Preserves commas inside TSV fields',

    tsvDocument.rows[1].cells[3] ===
      'Noun, Verb'

  )

  assert(

    'Preserves original row number',

    tsvDocument.rows[0].rowNumber === 2

  )

  console.groupEnd()


  // ========================================
  // Test group 2 — CSV parsing
  // ========================================

  console.group('2. CSV parsing')

  const csv = [

    'Japanese,Furigana,Meaning,Part of Speech',

    '全体,[ぜんたい],"Whole, entire, general",Noun',

    '勉強,[べんきょう],"Study; to study","Noun, Verb"',

    '言葉,[ことば],"A ""word""",Noun'

  ].join('\n')

  const csvDocument =
    parseImportText(csv)

  assert(

    'Detects CSV delimiter',

    csvDocument.delimiter === ','

  )

  assert(

    'Preserves commas inside quoted fields',

    csvDocument.rows[0].cells[2] ===
      'Whole, entire, general'

  )

  assert(

    'Preserves multiple quoted categories',

    csvDocument.rows[1].cells[3] ===
      'Noun, Verb'

  )

  assert(

    'Handles escaped quotation marks',

    csvDocument.rows[2].cells[2] ===
      'A "word"'

  )

  const multiline = parseImportText(

    'Japanese,Meaning\n' +

    '全体,"Whole,\nentire"\n' +

    '島,Island'

  )

  assert(

    'Handles quoted multiline fields',

    multiline.rows[0].cells[1] ===
      'Whole,\nentire'

  )

  assert(

    'Tracks physical line numbers',

    multiline.rows[1].rowNumber === 4

  )

  console.groupEnd()


  // ========================================
  // Test group 3 — Headers and mapping
  // ========================================

  console.group('3. Column mapping')

  const reordered = parseImportText(

    'Meaning\tPOS\tJapanese\tReading\n' +

    'Island\tNoun\t島\t[しま]'

  )

  const mapping =
    suggestColumnMapping(reordered)

  assert(

    'Maps reordered Japanese column',

    mapping.japanese === 2

  )

  assert(

    'Maps reordered meaning column',

    mapping.meaning === 0

  )

  assert(

    'Recognizes POS header alias',

    mapping.partOfSpeech === 1

  )

  assert(

    'Recognizes Reading header alias',

    mapping.furigana === 3

  )

  const noHeader = parseImportText(

    '旅行\tTravel\n' +

    '約束\tPromise'

  )

  const noHeaderMapping =
    suggestColumnMapping(noHeader)

  assert(

    'Detects headerless vocabulary',

    !noHeader.hasHeader

  )

  assert(

    'Suggests two-column mapping',

    noHeaderMapping.japanese === 0 &&

    noHeaderMapping.meaning === 1 &&

    noHeaderMapping.furigana === null

  )

  assert(

    'Rejects missing required mapping',

    validateColumnMapping(

      {
        ...mapping,
        meaning: null
      },

      4

    ).length > 0

  )

  assert(

    'Rejects reused source columns',

    validateColumnMapping(

      {
        ...mapping,
        meaning: mapping.japanese
      },

      4

    ).length > 0

  )

  assert(

    'Rejects out-of-range column mapping',

    validateColumnMapping(

      {
        ...mapping,
        furigana: 99
      },

      4

    ).length > 0

  )

  console.groupEnd()


  // ========================================
  // Test group 4 — Optional fields
  // ========================================

  console.group('4. Optional fields')

  const optional = process(

    'Japanese\tFurigana\tMeaning\tPart of Speech\n' +

    '旅行\t\tTravel\t\n' +

    '約束\t\tPromise\tNoun'

  )

  assert(

    'Accepts missing Furigana',

    optional.rows[0].status === 'valid'

  )

  assert(

    'Preserves empty Furigana',

    optional.rows[0].input.furigana === ''

  )

  assert(

    'Preserves empty part of speech',

    optional.rows[0].input.partOfSpeech === ''

  )

  assert(

    'Academic assignment is optional',

    optional.rows[0].input.course === '' &&

    optional.rows[0].input.lesson === ''

  )

  assert(

    'Accepts two-column vocabulary',

    process(

      '日本語\tJapanese'

    ).summary.valid === 1

  )

  console.groupEnd()


  // ========================================
  // Test group 5 — Furigana validation
  // ========================================

  console.group('5. Furigana validation')

  const furiganaResult = process([

    'Japanese\tFurigana\tMeaning',

    '地理\tちり\tGeography',

    '島\t[しま]\tIsland',

    '楽しむ\t[たの]しむ\tTo enjoy',

    '美しい\t[うつく]い\tBeautiful',

    'こんにちは\tこんにちは\tHello',
    '余韻\t[よ][いん]\tLingering impression',
    '今日\t[きょう]\tToday',
    '図書館\t[としょ][かん]\tLibrary'

  ].join('\n'))

  assert(

    'Automatically brackets plain kanji readings',

    furiganaResult.rows[0].input.furigana ===
      '[ちり]'

  )

  assert(

    'Preserves existing bracket notation',

    furiganaResult.rows[1].input.furigana ===
      '[しま]'

  )

  assert(

    'Accepts mixed kanji-kana notation',

    furiganaResult.rows[2].status ===
      'valid'

  )

  assert(

    'Rejects mismatched Furigana',

    furiganaResult.rows[3].status ===
      'invalid'

  )

  assert(

    'Reports invalid Furigana issue',

    furiganaResult.rows[3].issues.some(

      issue =>
        issue.code === 'invalid-furigana'

    )

  )

  assert(

    'Accepts kana-only words',

    furiganaResult.rows[4].status ===
      'valid'

  )

  assert('Import preserves per-kanji brackets', furiganaResult.rows[5].status === 'valid' && furiganaResult.rows[5].input.furigana === '[よ][いん]')
  assert('Import preserves irregular group', furiganaResult.rows[6].status === 'valid' && furiganaResult.rows[6].input.furigana === '[きょう]')
  assert('Import rejects ambiguous groups', furiganaResult.rows[7].status === 'invalid')

  console.groupEnd()


  // ========================================
  // Test group 6 — Parts of speech
  // ========================================

  console.group('6. Parts of speech')

  const posResult = process([

    'Japanese\tMeaning\tPOS',

    '島\tIsland\tnoun',

    '勉強\tStudy\tVerb, Noun',

    '静か\tQuiet\tna-adjective',

    'とても\tVery\tadv.',

    '旅行\tTravel\tNoun/Noun',

    '約束\tPromise\tUnknownCategory',

    '言葉\tWord\t名詞'

  ].join('\n'))

  assert(

    'Normalizes lowercase categories',

    posResult.rows[0].input.partOfSpeech ===
      'Noun'

  )

  assert(

    'Supports multiple categories',

    posResult.rows[1].input.partOfSpeech ===
      'Noun, Verb'

  )

  assert(

    'Normalizes adjective subtypes',

    posResult.rows[2].input.partOfSpeech ===
      'Adjective'

  )

  assert(

    'Supports abbreviated categories',

    posResult.rows[3].input.partOfSpeech ===
      'Adverb'

  )

  assert(

    'Removes repeated categories',

    posResult.rows[4].input.partOfSpeech ===
      'Noun'

  )

  assert(

    'Rejects unknown categories',

    posResult.rows[5].status === 'invalid'

  )

  assert(

    'Supports Japanese category names',

    posResult.rows[6].input.partOfSpeech ===
      'Noun'

  )

  console.groupEnd()


  // ========================================
  // Test group 7 — Duplicate detection
  // ========================================

  console.group('7. Duplicate detection')

  const existingWords: VocabularyWord[] = [

    {

      id: 'existing-1',

      japanese: '地理',

      furigana: '[ちり]',

      meaning: 'Geography',

      partOfSpeech: 'Noun',

      course: 'Japanese III',

      lesson: 'Lesson 11',

      createdAt: 0,

      updatedAt: 0

    }

  ]

  const duplicates = process([

    'Japanese\tFurigana\tMeaning',

    '地理\t[ちり]\tGeography',

    '地理\t\tGeography',

    '地理\t[ちり]\tPhysical geography',

    '島\t[しま]\tIsland',

    '島\t[しま]\tIsland',

    '島\t\tIsland'

  ].join('\n'), existingWords)

  assert(

    'Detects existing vocabulary duplicate',

    duplicates.rows[0].status ===
      'duplicate'

  )

  assert(

    'Detects duplicate with missing reading',

    duplicates.rows[1].status ===
      'duplicate'

  )

  assert(

    'Allows separate meanings',

    duplicates.rows[2].status ===
      'valid'

  )

  assert(

    'Accepts first occurrence in import',

    duplicates.rows[3].status ===
      'valid'

  )

  assert(

    'Detects repeated imported vocabulary',

    duplicates.rows[4].status ===
      'duplicate'

  )

  assert(

    'Detects imported duplicate with no reading',

    duplicates.rows[5].status ===
      'duplicate'

  )

  assert(

    'Reports correct duplicate count',

    duplicates.summary.duplicate === 4

  )

  assert(

    'Extracts only importable vocabulary',

    getImportableVocabulary(
      duplicates
    ).length === 2

  )

  console.groupEnd()


  // ========================================
  // Test group 8 — Invalid data
  // ========================================

  console.group('8. Invalid data')

  const invalid = process([

    'Japanese\tFurigana\tMeaning',

    '\t\tMissing Japanese',

    '約束\t[やくそく]\t',

    '島\t[しま]\tIsland',

    '旅行\t[りょこう]\tTravel\textra'

  ].join('\n'))

  assert(

    'Rejects missing Japanese',

    invalid.rows[0].status === 'invalid'

  )

  assert(

    'Rejects missing meaning',

    invalid.rows[1].status === 'invalid'

  )

  assert(

    'Rejects inconsistent column counts',

    invalid.rows[3].issues.some(

      issue =>

        issue.code ===
          'column-count-mismatch'

    )

  )

  assert(

    'Reports correct number of invalid rows',

    invalid.summary.invalid === 3

  )

  assert(

    'Valid rows survive neighboring errors',

    invalid.rows[2].status === 'valid'

  )

  assertThrows(

    'Rejects empty import text',

    () => parseImportText('')

  )

  assertThrows(

    'Rejects unclosed quoted fields',

    () => parseImportText(

      'Japanese,Meaning\n島,"Island',

      {
        delimiter: ','
      }

    )

  )

  console.groupEnd()


  // ========================================
  // Test group 9 — File formatting
  // ========================================

  console.group('9. File formatting')

  const formatted = parseImportText(

    '\uFEFFJapanese\tMeaning\r\n' +

    '\r\n' +

    ' 島 \t Island \r\n' +

    '旅行\tTravel\r\n'

  )

  assert(

    'Removes UTF-8 byte order mark',

    formatted.headers[0] === 'Japanese'

  )

  assert(

    'Handles Windows line endings',

    formatted.rows.length === 2

  )

  assert(

    'Ignores blank lines',

    formatted.rows[0].rowNumber === 3

  )

  assert(

    'Trims surrounding whitespace',

    formatted.rows[0].cells[0] === '島' &&

    formatted.rows[0].cells[1] === 'Island'

  )

  console.groupEnd()


  // ========================================
  // Test results
  // ========================================

  console.log(
    `Passed: ${passed}`
  )

  console.log(
    `Failed: ${failed}`
  )

  console.log(
    `Total: ${passed + failed}`
  )

  console.groupEnd()

  return {

    passed,

    failed,

    total: passed + failed

  }

}
