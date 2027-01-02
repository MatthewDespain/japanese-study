import { RepositoryError } from '../../storage/repository/contracts'
import type { SettingsRepository } from '../repository/settingsRepository'
import type { ViewLayers, ViewLayer } from './preferenceMapping'
import { collectLegacyPreferences, emptyViewLayers } from './preferenceMapping'

/** Each missing document is its own durable migration marker. Existing
 * documents win over legacy keys, including deliberately empty overrides.
 * A partially successful migration resumes only the missing layer. */
export async function migratePreferences(repo:SettingsRepository,userId:string,local?:Pick<Storage,'getItem'>,session?:Pick<Storage,'getItem'>):Promise<ViewLayers>{
  const [device,view]=await Promise.all([repo.read(userId,'device'),repo.read(userId,'session')])
  const legacy=device.document&&view.document?emptyViewLayers():collectLegacyPreferences(local,session)
  async function migrate<L extends ViewLayer>(layer:L){
    const existing=layer==='device'?device:view
    if(existing.document)return
    try{
      await repo.commit({userId,layer,expectedRevision:null,operationId:crypto.randomUUID(),document:{version:1,userId,value:legacy[layer]} as import('../repository/settingsRepository').SettingsDocuments[L]})
    }catch(error){
      if(!(error instanceof RepositoryError)||error.code!=='conflict')throw error
    }
  }
  await migrate('device')
  await migrate('session')
  const [d,s]=await Promise.all([repo.read(userId,'device'),repo.read(userId,'session')])
  if(!d.document||!s.document)throw new RepositoryError('corrupt','Preference migration did not produce both documents')
  return {device:d.document.value,session:s.document.value}
}
