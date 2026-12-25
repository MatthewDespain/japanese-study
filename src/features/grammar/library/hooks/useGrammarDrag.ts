import { useLibraryEntryDrag } from '../../../../shared/library/useLibraryEntryDrag'
import type { LibraryRowSelection } from '../../../../shared/library/useRowSelection'
import { grammarDropEffect } from '../utils/grammarOrganization'

export function useGrammarDrag(selection: LibraryRowSelection, enabled: boolean, onDrop: (ids: readonly string[], target: string) => void) {
  return useLibraryEntryDrag({
    enabled, selection, onDrop,
    mimeType: 'application/x-japanese-study-grammar',
    payload: 'grammar',
    previewLabel: count => count + ' grammar point(s)',
    getDropEffect: grammarDropEffect
  })
}
