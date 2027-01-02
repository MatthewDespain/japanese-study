import { LOCAL_COLLECTION_ID } from '../../../shared/profile/domain/localProfile'
import type { KanjiInput } from '../types/kanji'
import { validateKanjiInput } from '../domain/kanjiValidation'
import { RepositoryError } from '../../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository, RepositoryRevision } from '../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../shared/storage/repository/indexeddb/requestDigest'
import { createStructuredStudyRepository } from '../../../shared/storage/repository/structuredStudyRepository'
import type { StructuredStudyCreateInput } from '../../../shared/storage/repository/structuredStudyRepository'
import { createKanjiCard, KANJI_RECALL_DIRECTIONS, KANJI_SETTINGS, validateStoredKanjiCards, validateStoredKanjiEntry, validateStoredKanjiSettings, validateKanjiAcademicMemberships } from './kanjiRecords'
import { createSm2CardManagement } from '../../../shared/storage/repository/sm2CardManagement'
import type { KanjiRepositoryRecords } from './kanjiRecords'
import { readStructuredReviewDay } from '../../../shared/storage/repository/structuredReviewDay'
import { createKanjiReviewDay } from '../study/review/kanjiReview'
import { validateKanjiReviewHistory } from './kanjiReviewHistory'

export interface KanjiRevision { kanjiRevision:RepositoryRevision; folderRevision:string }
export type KanjiCreateInput=StructuredStudyCreateInput<KanjiInput>
export type KanjiEditInput=KanjiCreateInput

/** Content service. The browser connection owns collection authority and lifetime. */
export function createKanjiRepository(repo:MultiScopeStudyRepository<KanjiRepositoryRecords>,collectionId=LOCAL_COLLECTION_ID) {
  const library=createStructuredStudyRepository<KanjiRepositoryRecords,KanjiInput,'kanjiRevision'>(repo,collectionId,{
    feature:'kanji',label:'Kanji',revisionKey:'kanjiRevision',identityLabel:'character',initialSettings:KANJI_SETTINGS,
    validateEntry:validateStoredKanjiEntry,validateCards:validateStoredKanjiCards,validateSettings:validateStoredKanjiSettings,
    validateMemberships:validateKanjiAcademicMemberships,
    validateDeletionHistory:(card,history)=>validateKanjiReviewHistory([card],history),
    entryKey:entry=>entry.character,
    normalize(input,entries,excludeId){
      const result=validateKanjiInput(input,entries,excludeId)
      if(!result.ok)throw new RepositoryError('invalid-request',result.issues.map(i=>i.path+': '+i.message).join('; '))
      return result.value
    },
    createEntry:(input,id,now)=>({...input,id,createdAt:now,updatedAt:now,position:0}),
    editEntry(input,before,now){
      const {position,id,createdAt,updatedAt,...oldInput}=before
      return {...input,id,position,createdAt,updatedAt:canonicalJson(input)===canonicalJson(oldInput)?updatedAt:now}
    },
    updatedAt:entry=>entry.updatedAt,
    createCards:(id,now)=>KANJI_RECALL_DIRECTIONS.map(direction=>createKanjiCard(id,direction,now,0))
  })
  const management=createSm2CardManagement<KanjiRepositoryRecords>(repo,'kanji',collectionId,validateStoredKanjiEntry,validateStoredKanjiCards)
  return {...library,
    readReviewDay(expected: KanjiRevision, now: number) {
      return readStructuredReviewDay(repo, {collectionId, feature:'kanji'}, 'Kanji', {revision:expected.kanjiRevision,folderRevision:expected.folderRevision}, now, validateStoredKanjiSettings, createKanjiReviewDay)
    },
    commit(request:Parameters<typeof library.commit>[0]){
      if(request.operationId.startsWith('kanji:metadata:')){
        const module=request.participants[0],mutation=module?.mutations[0]
        if(module?.expectedRevision===null||module?.mutations.length!==1||mutation?.store!=='cards'||mutation.kind!=='replace')
          throw new RepositoryError('invalid-request','Invalid Kanji card-management transaction.')
      }
      return library.commit(request)
    },
    prepareMetadata:(id:string,expected:KanjiRevision,cardId:string,field:'flagged'|'suspended',value:boolean)=>management.prepareMetadata(id,{revision:expected.kanjiRevision,folderRevision:expected.folderRevision},cardId,field,value),
    prepareReset:(id:string,expected:KanjiRevision,cardId:string,now:number)=>management.prepareReset(id,{revision:expected.kanjiRevision,folderRevision:expected.folderRevision},cardId,now),
    async refreshCardSnapshot(base:Awaited<ReturnType<typeof library.read>>,request:Parameters<typeof management.refreshSnapshot>[1],receipt:Parameters<typeof management.refreshSnapshot>[2]){
      if(base.kanjiRevision!==base.revision)throw new RepositoryError('conflict','Kanji snapshot revision mismatch.')
      const next=await management.refreshSnapshot(base,request,receipt)
      return {...next,kanjiRevision:next.revision}
    }
  }
}
