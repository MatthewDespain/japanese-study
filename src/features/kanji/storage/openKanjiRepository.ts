import { LOCAL_COLLECTION_ID } from '../../../shared/profile/domain/localProfile'
import { SHARED_FOLDER_DATABASE_VERSION } from '../../../shared/storage/repository/indexeddb/schema'
import type { MultiScopeStudyRepository } from '../../../shared/storage/repository/contracts'
import { createModuleFolderManagement } from '../../../shared/folders/repository/moduleFolderManagement'
import { createKanjiReviewRepository } from './kanjiReviewRepository'
import { createKanjiRepository } from './kanjiRepository'
import type { KanjiRepositoryRecords } from './kanjiRecords'

export interface KanjiAuthority {
  assert():void
  exclusive<T>(work:()=>Promise<T>):Promise<T>
}
type Connection=MultiScopeStudyRepository<KanjiRepositoryRecords>&{databaseVersion:number;close():void}

/** Takes ownership of an existing connection. No migration, schema creation,
 * or writes merely for opening. The app supplies its real authority guard. */
export async function connectKanjiRepository(repo:Connection,authority:KanjiAuthority,collectionId=LOCAL_COLLECTION_ID) {
  try {
    if(repo.databaseVersion!==SHARED_FOLDER_DATABASE_VERSION)throw new Error('Activate shared folders before opening Kanji.')
    let closed=false
    const check=()=>{if(closed)throw new Error('Kanji connection is closed.');authority.assert()}
    const readOnly=<A extends unknown[],T>(fn:(...args:A)=>Promise<T>)=>async(...args:A)=>{
      check()
      const result=await fn(...args)
      check()
      return result
    }
    const write=<A extends unknown[],T>(fn:(...args:A)=>Promise<T>)=>(...args:A)=>authority.exclusive(async()=>{
      check()
      // No post-commit exception masking a known receipt. A subsequent
      // read will fail closed if authority has changed.
      return fn(...args)
    })
    const raw=createKanjiRepository(repo,collectionId)
    const review=createKanjiReviewRepository(repo,collectionId)
    const reviewService={
      readReviewDay:readOnly(review.readReviewDay),prepareRating:readOnly(review.prepareRating),
      commitRating:write(review.commitRating),prepareUndo:readOnly(review.prepareUndo),
      commitUndo:write(review.commitUndo),refreshSnapshot:readOnly(review.refreshSnapshot)
    }
    const hierarchy=createModuleFolderManagement(repo,'kanji',collectionId)
    const service={
      read:readOnly(raw.read),prepareCreate:readOnly(raw.prepareCreate),prepareEdit:readOnly(raw.prepareEdit),
      prepareMemberships:readOnly(raw.prepareMemberships),prepareDelete:readOnly(raw.prepareDelete),
      prepareMetadata:readOnly(raw.prepareMetadata),prepareReset:readOnly(raw.prepareReset),refreshCardSnapshot:readOnly(raw.refreshCardSnapshot),commit:write(raw.commit)
    }
    const folderManagement={
      create:readOnly(hierarchy.create),rename:readOnly(hierarchy.rename),move:readOnly(hierarchy.move),
      previewDelete:readOnly(hierarchy.previewDelete),commit:write(hierarchy.commit)
    }
    const snapshot=await service.read()
    return {service,reviewService,folderManagement,snapshot,close:()=>{if(!closed){closed=true;repo.close()}}}
  }catch(error){repo.close();throw error}
}
export type KanjiStorageConnection=Awaited<ReturnType<typeof connectKanjiRepository>>
