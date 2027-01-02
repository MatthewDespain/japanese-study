import type { usePersistedSettings } from '../../../shared/settings/repository/usePersistedSettings'
import { appearanceDraft } from '../../../shared/settings/repository/appearanceEdits'
import type { AppearanceDraft } from '../../../shared/settings/repository/appearanceEdits'
import { createDefaultSettings } from '../../../shared/settings/defaults/settingsDefaults'
import { useAutoSaveDraft } from '../../../shared/settings/repository/useAutoSaveDraft'

export function useAppearanceEditor({state,saveAppearance,retry}:ReturnType<typeof usePersistedSettings>){
  const editor=useAutoSaveDraft(saveAppearance)
  const base=state.status==='ready'?state.data.user:undefined
  const value=editor.draft??(base?.document?appearanceDraft(base.document.value.appearance):null)
  function change(next:AppearanceDraft){if(!editor.blocked)editor.change(next)}
  function reset(){change(appearanceDraft(createDefaultSettings().appearance))}
  function reload(){editor.reset();retry()}
  return {value,blocked:editor.blocked,feedback:editor.feedback,change,reset,reload,flush:editor.flush}
}
export type AppearanceEditorState=ReturnType<typeof useAppearanceEditor>
