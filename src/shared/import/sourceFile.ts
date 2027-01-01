import { MAX_IMPORT_CHARACTERS, MAX_IMPORT_FILE_BYTES } from './limits'
import type { ImportParseOptions } from './types'

export interface ImportFileMessages {
  emptyText?: string
  emptyWorksheet?: string
}

export const IMPORT_FILE_EXTENSIONS = '.xlsx,.xls,.csv,.tsv,.txt'

export function getImportFileError(file: Pick<File, 'name' | 'size'>): string | null {
  if (!/\.(csv|tsv|txt|xlsx|xls)$/i.test(file.name)) {
    return 'Please select a CSV, TSV, TXT, or Excel file.'
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return 'The selected file is too large. The maximum file size is 8 MB.'
  }
  return null
}

export async function readImportFile(
  file: File,
  messages: ImportFileMessages = {}
): Promise<{ text: string; options: ImportParseOptions }> {
  const fileError = getImportFileError(file)
  if (fileError) throw new Error(fileError)

  const buffer = await file.arrayBuffer()
  if (/\.(xlsx|xls)$/i.test(file.name)) {
    let importer: typeof import('./excelImport')
    try {
      importer = await import('./excelImport')
    } catch (error) {
      console.error('Unable to load Excel importer', error)
      throw new Error('The Excel importer could not load. Refresh the page and retry. If using the development server, restart it with npm run dev -- --force.', { cause: error })
    }
    return {
      text: importer.importExcelFile(buffer, messages.emptyWorksheet),
      options: { delimiter: '\t', hasHeader: 'auto' }
    }
  }

  let text: string
  try {
    // Reject malformed UTF-8 before it can enter the preview or be stored.
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    throw new Error('The file could not be decoded as UTF-8. Save it using UTF-8 encoding and try again.')
  }
  if (text.length > MAX_IMPORT_CHARACTERS) throw new Error('The selected file contains too much text.')
  if (text.includes('\u0000')) throw new Error('Unsupported file encoding. Save the file as UTF-8 and try again.')
  if (!text.trim()) throw new Error(messages.emptyText ?? 'The selected file contains no import data.')
  return { text, options: { delimiter: 'auto', hasHeader: 'auto' } }
}
