import type { ColumnMapping, ImportFieldDefinition, ParsedImportDocument, ParsedImportRow } from './types'

export function normalizeImportText(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
}

function normalizeHeader(value: string): string {
  return normalizeImportText(value).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ')
}

export function createHeaderLookup<Field extends string>(fields: readonly ImportFieldDefinition<Field>[]) {
  const aliases = new Map<string, Field>()
  for (const field of fields) {
    for (const alias of field.aliases) {
      const header = normalizeHeader(alias)
      if (!aliases.has(header)) aliases.set(header, field.id)
    }
  }
  return (input: string): Field | null => aliases.get(normalizeHeader(input)) ?? null
}

export function createEmptyColumnMapping<Field extends string>(
  fields: readonly ImportFieldDefinition<Field>[]
): ColumnMapping<Field> {
  return Object.fromEntries(fields.map(field => [field.id, null])) as ColumnMapping<Field>
}

export function suggestHeaderMapping<Field extends string>(
  document: ParsedImportDocument,
  fields: readonly ImportFieldDefinition<Field>[],
  getHeaderField: (header: string) => Field | null
): ColumnMapping<Field> {
  const mapping = createEmptyColumnMapping(fields)
  if (!document.hasHeader) return mapping
  document.headers.forEach((header, index) => {
    const field = getHeaderField(header)
    if (field !== null && mapping[field] === null) mapping[field] = index
  })
  return mapping
}

export function validateImportMapping<Field extends string>(
  mapping: ColumnMapping<Field>,
  columnCount: number,
  fields: readonly ImportFieldDefinition<Field>[]
): string[] {
  const errors = fields
    .filter(field => field.required && mapping[field.id] === null)
    .map(field => `Map a column to ${field.label}.`)
  const columns = fields.map(field => mapping[field.id]).filter((column): column is number => column !== null)
  if (columns.some(column => !Number.isInteger(column) || column < 0 || column >= columnCount)) {
    errors.push('One or more column mappings are invalid.')
  }
  if (new Set(columns).size !== columns.length) {
    errors.push('Each source column may only be mapped once.')
  }
  return errors
}

export function readMappedField(row: ParsedImportRow, column: number | null): string {
  return column === null ? '' : row.cells[column]?.trim() ?? ''
}
