import {
  createEmptyColumnMapping as emptyMapping,
  createHeaderLookup,
  suggestHeaderMapping,
  validateImportMapping
} from '../../../../shared/import/columnMapping'
import { parseImportDocument } from '../../../../shared/import/delimitedText'
import type { ImportFieldDefinition, ImportParseOptions, ParsedImportDocument } from '../../../../shared/import/types'
import type { ImportColumnMapping, ImportField } from '../types/vocabImport'

export const VOCABULARY_IMPORT_FIELDS: readonly ImportFieldDefinition<ImportField>[] = [
  {
    id: 'japanese', label: 'Japanese', required: true,
    aliases: ['japanese', 'japanese word', 'word', 'term', 'vocabulary', 'kanji', '日本語', '単語']
  },
  {
    id: 'meaning', label: 'English meaning', required: true,
    aliases: ['meaning', 'english', 'english meaning', 'definition', 'translation', 'gloss', '意味', '英語']
  },
  {
    id: 'partOfSpeech', label: 'Part of speech', required: false,
    aliases: ['part of speech', 'parts of speech', 'partofspeech', 'partsofspeech', 'pos', 'word type', 'category', '品詞']
  },
  {
    id: 'notes', label: 'Notes', required: false,
    aliases: ['notes', 'note', 'explanation', 'description', '備考', '説明']
  }
]

const getHeaderField = createHeaderLookup(VOCABULARY_IMPORT_FIELDS)
const requiredHeaderFields = VOCABULARY_IMPORT_FIELDS.filter(field => field.required).map(field => field.id)

export function createEmptyColumnMapping(): ImportColumnMapping {
  return emptyMapping(VOCABULARY_IMPORT_FIELDS)
}

export function parseImportText(text: string, options: ImportParseOptions = {}): ParsedImportDocument {
  const document = parseImportDocument(text, options, {
    getHeaderField,
    requiredHeaderFields,
    messages: {
      emptyInput: 'Provide a vocabulary list before importing.',
      emptyRows: 'No vocabulary rows were found.',
      rowLimit: limit => `A maximum of ${limit} vocabulary entries may be imported at once.`,
      invalidDelimiters: 'Unable to parse the vocabulary list. Check quotation marks and delimiters.'
    }
  })
  // Do not silently drop readings from explicitly labelled old import files.
  const retiredHeaders = ['furigana', 'furigana (legacy)', 'reading', 'kana', 'pronunciation', 'ふりがな', '振り仮名', '読み方']
  if (document.hasHeader && document.headers.some(header => retiredHeaders.includes(header.normalize('NFKC').trim().toLowerCase()))) {
    throw new Error('Separate Furigana columns are no longer supported. Put readings in the Japanese column, e.g. 楽[たの]しむ, and remove the Furigana column.')
  }
  return document
}

export function suggestColumnMapping(document: ParsedImportDocument): ImportColumnMapping {
  const mapping = suggestHeaderMapping(document, VOCABULARY_IMPORT_FIELDS, getHeaderField)
  if (document.hasHeader) return mapping
  if (document.columnCount === 2) {
    return { ...mapping, japanese: 0, meaning: 1 }
  }
  if (document.columnCount >= 3 && document.columnCount <= 4) {
    return { ...mapping, japanese: 0, meaning: 1, partOfSpeech: 2, notes: document.columnCount === 4 ? 3 : null }
  }
  return mapping
}

export function validateColumnMapping(mapping: ImportColumnMapping, columnCount: number): string[] {
  return validateImportMapping(mapping, columnCount, VOCABULARY_IMPORT_FIELDS)
}
