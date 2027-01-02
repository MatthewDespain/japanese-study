import type { usePersistedSettings } from '../../../shared/settings/repository/usePersistedSettings'
import { profileEditDraft, validateProfileEdit } from '../../../shared/profile/repository/profileEdits'
import type { ProfileEditDraft } from '../../../shared/profile/repository/profileEdits'
import { useAutoSaveDraft } from '../../../shared/settings/repository/useAutoSaveDraft'

export function useProfileEditor({state,saveProfile,retry}:ReturnType<typeof usePersistedSettings>){
  const editor=useAutoSaveDraft(saveProfile)
  const profile=state.status==='ready'?state.data.profile.document?.profile:undefined
  const value=editor.draft??(profile?profileEditDraft(profile):{displayName:'',timeZone:''})
  const {errors}=validateProfileEdit(value)
  function change(key:keyof ProfileEditDraft,input:string){
    if(editor.blocked)return
    const next={...value,[key]:input}
    editor.change(next,!Object.keys(validateProfileEdit(next).errors).length)
  }
  function reload(){editor.reset();retry()}
  return {profile,value,errors,feedback:editor.feedback,blocked:editor.blocked,change,reload,flush:editor.flush}
}
export type ProfileEditorState=ReturnType<typeof useProfileEditor>
