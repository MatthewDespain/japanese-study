export function getLibraryPage<Entry>(entries: readonly Entry[], requestedPage: number, pageSize: number) {
  const pageCount = Math.max(1, Math.ceil(entries.length / pageSize))
  const page = Math.max(1, Math.min(requestedPage, pageCount))
  const firstIndex = (page - 1) * pageSize
  return { page, pageCount, firstIndex, pageEntries: entries.slice(firstIndex, firstIndex + pageSize) }
}

export function parsePageNumber(draft: string, max: number): number | null {
  if (!/^\d+$/.test(draft.trim())) return null
  const parsed = Number(draft)
  return Number.isFinite(parsed) ? Math.min(max, Math.max(1, parsed)) : null
}
