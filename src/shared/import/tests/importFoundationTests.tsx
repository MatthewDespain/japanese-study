import { renderToStaticMarkup } from 'react-dom/server'
import { utils, write } from 'xlsx'
import { createHeaderLookup, readMappedField, suggestHeaderMapping, validateImportMapping } from '../columnMapping'
import ImportMappingStep from '../components/ImportMappingStep'
import ImportPreviewStep from '../components/ImportPreviewStep'
import ImportSourceStep from '../components/ImportSourceStep'
import ImportStepper from '../components/ImportStepper'
import { getImportSourceRowRange, parseImportDocument } from '../delimitedText'
import { MAX_IMPORT_FILE_BYTES } from '../limits'
import { resolveImportNavigation } from '../navigation'
import type { ImportStep } from '../navigation'
import { getImportFileError, readImportFile } from '../sourceFile'
import type { ImportFieldDefinition, ImportValidationResult } from '../types'

export async function runImportFoundationTests() {
  let passed = 0
  let failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else {
      failed++
      console.error(label)
    }
  }

  type GrammarField = 'grammarPoint' | 'jlpt'
  const fields: readonly ImportFieldDefinition<GrammarField>[] = [
    { id: 'grammarPoint', label: 'Grammar point', aliases: ['Pattern', 'Grammar point'], required: true },
    { id: 'jlpt', label: 'JLPT level', aliases: ['JLPT level'], required: false }
  ]
  const getHeaderField = createHeaderLookup(fields)
  const profile = { getHeaderField, requiredHeaderFields: ['grammarPoint' as const] }
  const csv = '\uFEFFＪＬＰＴ_level,Pattern\r\nN4,"If, then\r\nmaybe"\r\n\r\nN5,"A ""quote"""'
  const document = parseImportDocument(csv, {}, profile)
  const mapping = suggestHeaderMapping(document, fields, getHeaderField)
  check('Auto-detection and aliases work with reordered Grammar fields',
    document.delimiter === ',' && document.hasHeader && mapping.grammarPoint === 1 && mapping.jlpt === 0)
  check('Quoted multiline content and physical source lines survive parsing',
    readMappedField(document.rows[0], mapping.grammarPoint) === 'If, then\nmaybe' && document.rows[1].rowNumber === 5)
  const normalized = csv.replace(/\r\n?/g, '\n')
  const firstRange = getImportSourceRowRange(csv, ',', document.rows[0].rowNumber)
  const secondRange = getImportSourceRowRange(csv, ',', document.rows[1].rowNumber)
  check('Source jump selects exact multiline row with CRLF and BOM', firstRange !== null && normalized.slice(firstRange.start,firstRange.end) === 'N4,"If, then\nmaybe"')
  check('Source jump skips empty lines and finds final row', secondRange !== null && normalized.slice(secondRange.start,secondRange.end) === 'N5,"A ""quote"""')
  check('Source jump includes first row BOM offset and handles missing row',getImportSourceRowRange('\uFEFF山\tMountain','\t',1)?.start===1&&getImportSourceRowRange(csv,',',99)===null)
  check('Escaped quotes survive parsing', readMappedField(document.rows[1], mapping.grammarPoint) === 'A "quote"')
  check('Unmapped optional fields read as empty text', readMappedField(document.rows[0], null) === '')
  check('Column validation uses schema labels and detects repeated source columns',
    validateImportMapping({ grammarPoint: null, jlpt: null }, 2, fields)[0] === 'Map a column to Grammar point.' &&
    validateImportMapping({ grammarPoint: 0, jlpt: 0 }, 2, fields).some(error => error.includes('only be mapped once')))
  check('Header and delimiter overrides take precedence',
    parseImportDocument(csv, { hasHeader: false, delimiter: ',' }, profile).rows.length === 3)

  const getKanjiField = createHeaderLookup([
    { id: 'character', label: 'Character', aliases: ['Kanji'], required: true },
    { id: 'onReading', label: 'On’yomi', aliases: ['On reading'], required: false }
  ])
  const kanji = parseImportDocument('Kanji\tOn reading\n山\tサン', {}, {
    getHeaderField: getKanjiField,
    requiredHeaderFields: ['character']
  })
  check('The parser accepts a distinct Kanji schema', kanji.hasHeader && kanji.rows[0]?.cells[1] === 'サン')

  function navigate(targetStep: ImportStep, options?: { valid?: boolean; useMapping?: boolean }) {
    return resolveImportNavigation({
      currentStep: 0, targetStep, text: csv, options: {}, document: options?.useMapping ? document : null,
      mapping: options?.useMapping ? { grammarPoint: null, jlpt: 0 } : mapping,
      parse: (text, parseOptions) => parseImportDocument(text, parseOptions, profile),
      suggestMapping: source => suggestHeaderMapping(source, fields, getHeaderField),
      validateMapping: (columns, count) => validateImportMapping(columns, count, fields),
      hasValidRows: () => options?.valid ?? true
    })
  }
  check('Jumping to mapping prepares the document and suggestions', navigate(1).preparedSource?.mapping.grammarPoint === 1)
  check('Invalid mapping sends a forward jump back to mapping', navigate(3, { useMapping: true }).step === 1)
  check('A valid mapping opens the preview even with no importable entries', navigate(2, { valid: false }).step === 2)
  check('The final step requires valid data', navigate(3, { valid: false }).step === 2 && navigate(3).step === 3)

  const mappingMarkup = renderToStaticMarkup(<ImportMappingStep
    document={document} mapping={mapping} fields={fields} errors={[]} title="Map grammar"
    description="Choose grammar fields." onChange={() => {}} onReset={() => {}}
  />)
  check('The mapping screen shows configured fields and numbers its source preview from 1',
    mappingMarkup.includes('Grammar point *') && mappingMarkup.includes('<td>1</td>'))
  const previewResult: ImportValidationResult<{ point: string }, 'duplicate-pattern'> = {
    rows: [
      { rowNumber: 4, input: { point: 'First item' }, status: 'valid', issues: [] },
      { rowNumber: 10, input: { point: 'Second item' }, status: 'duplicate',
        issues: [{ code: 'duplicate-pattern', severity: 'warning', message: 'Already added' }] }
    ],
    summary: { total: 2, valid: 1, duplicate: 1, invalid: 0, warningRows: 1 }
  }
  const previewMarkup = renderToStaticMarkup(<ImportPreviewStep
    result={previewResult} columns={[{ key: 'point', label: 'Grammar point', render: row => row.input.point }]}
    title="Review grammar" description="Check your sample." emptyMessage="No matches." onEditSourceRow={() => {}}
  />)
  check('The shared preview accepts feature cells and issue text',
    previewMarkup.includes('Grammar point') && previewMarkup.includes('First item') && previewMarkup.includes('Already added'))
  check('The preview numbers rows sequentially regardless of original line numbers',
    previewMarkup.includes('class="import-row-number">1</td>') && previewMarkup.includes('class="import-row-number">2</td>'))
  check('Only problematic preview rows expose keyboard-accessible source jump',previewMarkup.includes('duplicate import-source-link')&&previewMarkup.includes('aria-label="Edit source row 2"')&&!previewMarkup.includes('aria-label="Edit source row 1"'))
  const stepperMarkup = renderToStaticMarkup(
    <ImportStepper steps={['Source', 'Mapping', 'Preview', 'Folders']} currentStep={2} completed={false} disabled={false} onStep={() => {}} />
  )
  check('The stepper exposes progress and the current step', stepperMarkup.includes('aria-label="Import progress"') && stepperMarkup.includes('aria-current="step"'))

  const sourceMarkup = renderToStaticMarkup(<ImportSourceStep text="" options={{}} title="Source" description="Data" label="Vocabulary data" inputId="fixture-data" onTextChange={() => {}} onOptionsChange={() => {}} onLoadingChange={() => {}} />)
  check('Tab insertion is unconditional, with instructions and no mode checkbox', !sourceMarkup.includes('Tab inserts separators') && !sourceMarkup.includes('type="checkbox"') && sourceMarkup.includes('Press Tab to insert a column separator.'))
  check('Import source text field references its keyboard instructions', sourceMarkup.includes('aria-describedby="fixture-data-hint"') && sourceMarkup.includes('id="fixture-data-hint"'))

  const textFile = await readImportFile(new File(['山\tサン'], 'kanji.TSV'))
  check('Text files use strict UTF-8 and let the upload auto-detect formatting',
    textFile.text === '山\tサン' && textFile.options.delimiter === 'auto')
  let encodingError = ''
  try {
    await readImportFile(new File([Uint8Array.of(0xff)], 'invalid.csv'))
  } catch (error) {
    encodingError = error instanceof Error ? error.message : String(error)
  }
  check('Invalid UTF-8 is rejected before import', encodingError.includes('could not be decoded as UTF-8'))
  check('Upload limits and supported extensions are checked before reading',
    getImportFileError({ name: 'large.csv', size: MAX_IMPORT_FILE_BYTES + 1 })?.includes('8 MB') === true &&
    getImportFileError({ name: 'unsupported.json', size: 10 })?.includes('Please select') === true)

  const workbook = utils.book_new()
  utils.book_append_sheet(workbook, utils.aoa_to_sheet([['Kanji', 'Reading'], ['山', 'サン']]), 'First')
  utils.book_append_sheet(workbook, utils.aoa_to_sheet([['Ignore this worksheet']]), 'Second')
  const bytes: ArrayBuffer = write(workbook, { bookType: 'xlsx', type: 'array' })
  const excel = await readImportFile(new File([bytes], 'kanji.xlsx'))
  check('Excel reads the first worksheet as TSV with automatic header detection',
    excel.options.delimiter === '\t' && excel.options.hasHeader === 'auto' &&
    parseImportDocument(excel.text, { ...excel.options, hasHeader: true }).rows[0]?.cells[1] === 'サン' &&
    !excel.text.includes('Ignore this worksheet'))
  return { passed, failed }
}
