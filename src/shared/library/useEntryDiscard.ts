import { useState } from 'react'

// Ignore empty optional fields and folder-selection order, but preserve the order
// of formation rules/examples and changes to user-entered text.
export function entryDraftSignature(draft: unknown, folderIds: readonly string[]): string {
  return JSON.stringify([draft, [...new Set(folderIds)].sort()], (_key, value: unknown) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return Object.fromEntries(Object.entries(value).filter(([, field]) => field !== '' && field !== undefined)
        .sort(([a], [b]) => a.localeCompare(b)))
    }
    return value
  })
}

export function useEntryDiscard(draft: unknown, folderIds: readonly string[], onClose: () => void, isSaving: () => boolean) {
  const signature = entryDraftSignature(draft, folderIds)
  const [initialSignature] = useState(() => signature)
  const [open, setOpen] = useState(false)
  function requestClose() {
    if (isSaving() || open) return
    if (signature === initialSignature) onClose()
    else setOpen(true)
  }
  return {
    open, requestClose,
    keepEditing: () => setOpen(false),
    discard: () => { if (!isSaving()) onClose() }
  }
}
