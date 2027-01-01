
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

    'Japanese\tNotes\tMeaning\tPart of Speech',

    '地理[ちり]\t\tGeography\tNoun',

    '勉強[べんきょう]\t\tStudy; to study\tNoun, Other'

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
      'Noun, Other'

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

    'Japanese,Notes,Meaning,Part of Speech',

    '全体[ぜんたい],,"Whole, entire, general",Noun',

    '勉強[べんきょう],,"Study; to study","Noun, Other"',

    '言葉[ことば],,"A ""word""",Noun'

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
      'Noun, Other'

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

    'Meaning\tPOS\tJapanese\tNotes\n' +

    'Island\tNoun\t島[しま]\tA note'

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

    'Recognizes Notes header',

    mapping.notes === 3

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

    noHeaderMapping.notes === null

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
        notes: 99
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

    'Japanese\tNotes\tMeaning\tPart of Speech\n' +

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

    'Japanese\tMeaning',

    '地理[ちり]\tGeography',

    '島[しま]\tIsland',

    '楽[たの]しむ\tTo enjoy',

    '美[うつくしい\tBeautiful',

    'こんにちは\tHello',
    '余韻[よ][いん]\tLingering impression',
    '今日[きょう]\tToday',
    '図書館[としょ][かん]\tLibrary'

  ].join('\n'))

  assert(

    'Extracts grouped inline kanji reading',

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

    '勉強\tStudy\tOther, Noun',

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
      'Noun, Other'

  )

  assert(

    'Preserves adjective subtype',

    posResult.rows[2].input.partOfSpeech ===
      'な-Adjective'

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

    'Japanese\tMeaning',

    '地理[ちり]\tGeography',

    '地理\tGeography',

    '地理[ちり]\tPhysical geography',

    '島[しま]\tIsland',

    '島[しま]\tIsland',

    '島\tIsland'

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

    'Japanese\tMeaning',

    '\tMissing Japanese',

    '約束[やくそく]\t',

    '島[しま]\tIsland',

    '旅行[りょこう]\tTravel\textra'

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
  // Optional Notes follow the same text parser and duplicate policy.
  const note = '**Usage**\n- 地[ち]理[り]';
  const withNotes = process('Japanese\tMeaning\tNotes\n地理\tGeography\t"' + note + '"\n島\tIsland\n山\tMountain\t')
  assert('Notes mapped automatically and formatted content preserved', withNotes.rows[0].input.notes === note && withNotes.rows[0].status === 'valid')
  assert('Blank or omitted trailing Notes remain optional', withNotes.summary.valid === 3 && withNotes.rows.slice(1).every(row => row.input.notes === undefined))
  assert('Existing two-column imports still omit Notes', process('島\tIsland').rows[0].input.notes === undefined)
  assert('Headerless four-column import maps Notes last', process('島[しま]\tIsland\tNoun\tIsland note').rows[0].input.notes === 'Island note')
  assert('Notes alias and reordered quoted CSV preserved', process('Description,Meaning,Japanese\n"One, two\n*Example*",Island,島').rows[0].input.notes === 'One, two\n*Example*')
  assert('Notes do not make duplicates distinct', process('Japanese\tMeaning\tNotes\n島\tIsland\tOne\n島\tIsland\tTwo').rows[1].status === 'duplicate')
  assert('Notes do not relax other column-count rules', process('Japanese\tMeaning\tPOS\tNotes\n島\tIsland').rows[0].status === 'invalid')

  const inline = process('Japanese\tMeaning\tPOS\tNotes\n楽[たの]しむ\tTo enjoy\tう-Verb\t**Usage**\n余[よ]韻[いん]\tAfterglow\tNoun\t\n余韻[よ][いん]\tLingering effect\tNoun\t\n今日[きょう]\tToday\tNoun\t')
  assert('Inline annotations become plain Japanese and stored reading',inline.rows[0].input.japanese==='楽しむ'&&inline.rows[0].input.furigana==='[たの]しむ'&&inline.summary.valid===4)
  assert('Notes and POS survive inline conversion',inline.rows[0].input.notes==='**Usage**'&&inline.rows[0].input.partOfSpeech==='う-Verb')
  assert('Both per-kanji inline variants preserve segments',inline.rows[1].input.furigana==='[よ][いん]'&&inline.rows[2].input.furigana==='[よ][いん]')
  assert('Irregular grouped reading stays grouped',inline.rows[3].input.furigana==='[きょう]'&&inline.rows[3].input.japanese==='今日')
  assert('Unannotated and kana-only input remains valid',process('Japanese\tMeaning\n楽しい\tFun\nありがとう\tThanks').summary.valid===2)
  assert('Malformed inline furigana never becomes importable',process('Japanese\tMeaning\n楽[たの\tTo enjoy\n地[ち]理\tGeography\n楽[]しむ\tTo enjoy').summary.invalid===3)
  assert('Headerless inline layout supports POS and Notes',process('島[しま]\tIsland\tNoun\tIsland note').rows[0].input.notes==='Island note'&&process('島[しま]\tIsland\tNoun').summary.valid===1)
  assert('Unannotated headerless input follows Japanese/Meaning/POS',process('島\tIsland\tNoun').rows[0].input.furigana===''&&process('島\tIsland\tNoun').summary.valid===1)
  assertThrows('Separate Furigana header rejected with migration instruction',()=>parseImportText('Japanese\tFurigana\tMeaning\n島\t[しま]\tIsland'))
  assertThrows('Separate Reading alias also rejected',()=>parseImportText('Japanese\tReading\tMeaning\n島\t[しま]\tIsland'))
  assert('Duplicate detection uses normalized Japanese and reading',process('Japanese\tMeaning\n地[ち]理[り]\tGeography\n地理[ちり]\tGeography').rows[1].status==='duplicate')
  assert('Inline spelling detects duplicates of stored legacy records',process('Japanese\tMeaning\n地[ち]理[り]\tGeography',existingWords).rows[0].status==='duplicate')

  const taxonomy = process('Japanese\tMeaning\tPOS\n美しい\tBeautiful\ti-adjective\n静か\tQuiet\t形容動詞\n食べる\tEat\tichidan verb\n走る\tRun\tgodan verb\n本\tCounter for long objects\t助数詞\n便利な\tConvenient\tな-Adjective\n高い\tHigh\tい-Adjective\n見る\tSee\t１-dan Verb\n書く\tWrite\t5-dan Verb')
  assert('Import distinguishes both adjective subtypes, both verb subtypes, and counters',
    taxonomy.summary.valid===9&&taxonomy.rows.map(row=>row.input.partOfSpeech).join('|')==='い-Adjective|な-Adjective|る-Verb|う-Verb|Counter|な-Adjective|い-Adjective|る-Verb|う-Verb')
  assert('Import rejects retired unspecialized verb/adjective labels',process('Japanese\tMeaning\tPOS\n来る\tCome\tVerb\n綺麗\tPretty\tAdjective').summary.invalid===2)
  assert('Import supports multiple new categories in canonical order',process('Japanese\tMeaning\tPOS\n一つ\tOne\tCounter/Noun/Other').rows[0].input.partOfSpeech==='Noun, Counter, Other')
  assert('Unknown POS still produces a validation issue rather than Other',process('Japanese\tMeaning\tPOS\n島\tIsland\tNotAPos').rows[0].input.partOfSpeech===''&&process('Japanese\tMeaning\tPOS\n島\tIsland\tNotAPos').rows[0].issues.some(issue=>issue.code==='unknown-part-of-speech'))

  assert('New canonical Japanese verb labels are accepted directly',process('Japanese\tMeaning\tPOS\n食べる\tEat\tる-Verb\n書く\tWrite\tう-Verb').rows.map(row=>row.input.partOfSpeech).join('|')==='る-Verb|う-Verb')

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
