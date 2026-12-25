import { useLibraryContextMenu } from '../../../../shared/library/useLibraryContextMenu'
import type { LibraryRowSelection } from '../../../../shared/library/useRowSelection'

export function useVocabularyContextMenu(selection:LibraryRowSelection) {
  const {menu,...actions}=useLibraryContextMenu(selection)
  return {...actions,menu:menu?{...menu,wordId:menu.entryId}:null}
}
