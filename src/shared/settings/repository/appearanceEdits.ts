import { RepositoryError } from '../../storage/repository/contracts'
import { canonicalJson } from '../../storage/repository/indexeddb/requestDigest'
import type { AppearanceSettings } from '../domain/settingsTypes'
import { normalizeUserSettings } from '../validation/settingsValidation'
import type { SettingsReadResult, SettingsRepository, SettingsWrite } from './settingsRepository'

export type AppearanceDraft=Omit<AppearanceSettings,'folderWidth'>
export function appearanceDraft(value:AppearanceSettings):AppearanceDraft {
  const {theme,interfaceScale,flashcardScale,sidebarWidth,reducedMotion,flipAnimation,navigationAnimation,interfaceAnimation}=value
  return {theme,interfaceScale,flashcardScale,sidebarWidth,reducedMotion,flipAnimation,navigationAnimation,interfaceAnimation}
}
export function prepareAppearanceEdit(userId:string,base:SettingsReadResult<'user'>,draft:AppearanceDraft,operationId:string):SettingsWrite<'user'>|null{
  if(!base.revision||!base.document||base.document.userId!==userId)throw new RepositoryError('invalid-request','User settings are unavailable.')
  const prior=base.document.value
  // Project only editable fields. The device folder-width control is independent.
  const value={...prior,appearance:{...prior.appearance,...appearanceDraft({...draft,folderWidth:prior.appearance.folderWidth})}}
  if(canonicalJson(normalizeUserSettings(value))!==canonicalJson(value))throw new RepositoryError('invalid-request','Check the appearance values.')
  if(canonicalJson(value)===canonicalJson(prior))return null
  return {userId,layer:'user',expectedRevision:base.revision,operationId,document:{...base.document,value}}
}
export async function saveAppearanceEdit(repo:SettingsRepository,userId:string,base:SettingsReadResult<'user'>,draft:AppearanceDraft,operationId:string=crypto.randomUUID()){
  const request=prepareAppearanceEdit(userId,base,draft,operationId)
  if(!request){
    const current=await repo.read(userId,'user')
    if(current.revision!==base.revision)throw new RepositoryError('conflict','Settings changed; reload before saving.')
    return current
  }
  let receipt
  try{receipt=await repo.commit(request)}
  catch(error){
    if(!(error instanceof RepositoryError)||error.code!=='unknown-outcome')throw error
    try{receipt=await repo.commit(request)}catch{throw new RepositoryError('unknown-outcome','Could not verify the appearance save. Reload before editing again.')}
  }
  let current
  try{current=await repo.read(userId,'user')}catch{throw new RepositoryError('unknown-outcome','Could not verify saved appearance settings. Reload before editing again.')}
  if(current.revision!==receipt.revision)throw new RepositoryError('conflict','Settings changed after saving. Reload before editing again.')
  if(canonicalJson(current.document)!==canonicalJson(request.document))throw new RepositoryError('unknown-outcome','Saved appearance settings could not be verified.')
  return current
}
