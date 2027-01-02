import { LOCAL_COLLECTION_ID } from '../../profile/domain/localProfile'
import { createSharedFolderRepository } from './sharedFolderRepository'
import { readSharedFolderAuthority } from './sharedFolderAuthority'
import { RepositoryError } from '../../storage/repository/contracts'
import type { MultiScopeStudyRepository, RepositoryRecords, RepositoryCommit, MultiScopeRepositoryCommit } from '../../storage/repository/contracts'

/** Hierarchy commands are separate from module content commands. Deletion
 * counts explicit assignments only (academic Vocabulary assignments cannot
 * be removed by deleting a custom folder). No foreign content is mutated. */
export function createModuleFolderManagement(repo:MultiScopeStudyRepository<RepositoryRecords>, module:'grammar'|'kanji', collectionId=LOCAL_COLLECTION_ID) {
  const folders=createSharedFolderRepository(repo,collectionId,()=>[])
  const conflict=()=>{throw new RepositoryError('conflict','Shared folders changed. Reload and review the operation.')}
  async function authority(expected:string) {
    const marker=await readSharedFolderAuthority(repo,collectionId)
    if(!marker || marker.revision!==expected) conflict()
  }
  async function guard(plan:RepositoryCommit<RepositoryRecords>|null,expected:string):Promise<MultiScopeRepositoryCommit<RepositoryRecords>|null> {
    if(!plan)return null
    if(plan.expectedRevision!==expected)conflict()
    const state=await repo.read({collectionId,feature:module},'settings',{kind:'keys',ids:[]})
    return {collectionId,operationId:module+'-folders:'+plan.operationId,participants:[{feature:'folders',expectedRevision:expected,mutations:plan.mutations},{feature:module,expectedRevision:state.revision,mutations:[]}]}
  }
  return {
    async create(op:string,expected:string,id:string,name:string,parent:string,now:number) {
      await authority(expected)
      return guard(await folders.prepareCreate(op,id,name,now,parent),expected)
    },
    async rename(op:string,expected:string,id:string,name:string,now:number) {
      await authority(expected)
      return guard(await folders.prepareRename(op,id,name,now),expected)
    },
    async move(op:string,expected:string,ids:readonly string[],target:string,now:number) {
      await authority(expected)
      return guard(await folders.prepareMove(op,ids,target,now),expected)
    },
    async previewDelete(op:string,expected:string,ids:readonly string[]) {
      await authority(expected)
      const preview=await folders.prepareDelete(module+'-folders:'+op,ids)
      if(preview.request.participants[0].expectedRevision!==expected)conflict()
      return preview
    },
    async commit(plan:MultiScopeRepositoryCommit<RepositoryRecords>) {
      if(plan.collectionId!==collectionId||!plan.operationId.startsWith(module+'-folders:')||
         plan.participants[0]?.feature!=='folders'||plan.participants.some(p=>p.mutations.some(m=>p.feature==='folders'?m.store!=='folders':m.store!=='folderMemberships'||m.kind!=='delete')))
        throw new RepositoryError('invalid-request','Not a shared hierarchy plan.')
      return repo.commitAcrossScopes(plan)
    }
  }
}
