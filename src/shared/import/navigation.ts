import type { ColumnMapping, ImportParseOptions, ParsedImportDocument } from './types'

export type ImportStep = 0 | 1 | 2 | 3

interface ParsedSource<Field extends string> {
  document: ParsedImportDocument
  mapping: ColumnMapping<Field>
}

interface ImportNavigationOptions<Field extends string> {
  currentStep: ImportStep
  targetStep: ImportStep
  text: string
  options: ImportParseOptions
  document: ParsedImportDocument | null
  mapping: ColumnMapping<Field>
  parse: (text: string, options: ImportParseOptions) => ParsedImportDocument
  suggestMapping: (document: ParsedImportDocument) => ColumnMapping<Field>
  validateMapping: (mapping: ColumnMapping<Field>, columnCount: number) => string[]
  hasValidRows: (document: ParsedImportDocument, mapping: ColumnMapping<Field>) => boolean
  messages?: {
    missingSource?: string
    emptyRows?: string
    parseFailure?: string
    noValidRows?: string
  }
}

interface ImportNavigation<Field extends string> {
  step: ImportStep
  error?: string
  preparedSource?: ParsedSource<Field>
}

export function resolveImportNavigation<Field extends string>({
  currentStep, targetStep, text, options, document, mapping, parse, suggestMapping, validateMapping, hasValidRows, messages
}: ImportNavigationOptions<Field>): ImportNavigation<Field> {
  if (targetStep <= currentStep) return { step: targetStep }
  if (!text.trim()) return { step: 0, error: messages?.missingSource ?? 'Enter or upload source data first.' }

  let source: ParsedSource<Field>
  let preparedSource: ParsedSource<Field> | undefined
  if (document) {
    source = { document, mapping }
  } else {
    try {
      const parsed = parse(text, options)
      if (!parsed.rows.length) return { step: 0, error: messages?.emptyRows ?? 'The source contains no data rows.' }
      source = { document: parsed, mapping: suggestMapping(parsed) }
      preparedSource = source
    } catch (error) {
      return { step: 0, error: error instanceof Error ? error.message : messages?.parseFailure ?? 'Unable to parse the import source.' }
    }
  }

  if (targetStep === 1) return { step: 1, preparedSource }
  const errors = validateMapping(source.mapping, source.document.columnCount)
  if (errors.length) return { step: 1, error: errors.join(' '), preparedSource }
  if (targetStep === 2) return { step: 2, preparedSource }
  if (!hasValidRows(source.document, source.mapping)) {
    return { step: 2, error: messages?.noValidRows ?? 'There are no valid rows to import.', preparedSource }
  }
  return { step: 3, preparedSource }
}
