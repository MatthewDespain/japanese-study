import { RepositoryError } from '../../storage/repository/contracts'
import { createSettingsRecoveryRepository } from './settingsRecoveryRepository'
import type { SettingsRecoveryRepository } from './settingsRecoveryRepository'
import type { ProfileRepository } from '../../profile/repository/profileRepository'
import type { SettingsRepository, SettingsLayer, SettingsWrite } from './settingsRepository'
import { createDocumentRepository } from './documentTransactions'
import type { DocumentStore, Documents } from './documentTransactions'

function validateLayer(layer:SettingsLayer){
  if(layer!=='user'&&layer!=='device'&&layer!=='session')throw new RepositoryError('invalid-request','Unknown settings layer')
}
export function createUserDocumentPorts(store:DocumentStore,owner:string):{profile:ProfileRepository;settings:SettingsRepository;recovery:SettingsRecoveryRepository}{
  const repo=createDocumentRepository(store,owner)
  return {recovery:createSettingsRecoveryRepository(store,owner),profile:{
    read:userId=>repo.read(userId,'profile'),
    commit:request=>repo.commit({...request,kind:'profile'}),
  },settings:{
    read:async(userId,layer)=>{validateLayer(layer);return repo.read(userId,layer)},
    commit:async <L extends SettingsLayer>(request:SettingsWrite<L>)=>{validateLayer(request.layer);return repo.commit({...request,kind:request.layer,document:request.document as Documents[L]})},
  }}
}
