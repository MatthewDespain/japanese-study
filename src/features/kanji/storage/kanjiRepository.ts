import type { KanjiInput } from '../types/kanji'
import { validateKanjiInput } from '../domain/kanjiValidation'
import { RepositoryError } from '../../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository, RepositoryRevision } from '../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../shared/storage/repository/indexeddb/requestDigest'
import { createStructuredStudyRepository } from '../../../shared/storage/repository/structuredStudyRepository'
import type { StructuredStudyCreateInput } from '../../../shared/storage/repository/structuredStudyRepository'
import { createKanjiCard, KANJI_RECALL_DIRECTIONS, KANJI_SETTINGS, validateStoredKanjiCards, validateStoredKanjiEntry, validateStoredKanjiSettings, validateKanjiAcademicMemberships } from './kanjiRecords'
import type { KanjiRepositoryRecords } from './kanjiRecords'
import { validateKanjiReviewHistory } from './kanjiReviewHistory'

export interface KanjiRevision { kanjiRevision:RepositoryRevision; folderRevision:string }
export type KanjiCreateInput=StructuredStudyCreateInput<KanjiInput>
export type KanjiEditInput=KanjiCreateInput

/** Not mounted by the application. A supplied test or future activated
 * repository owns its connection and collection authority. No live opener. */
export function createKanjiRepository(repo:MultiScopeStudyRepository<KanjiRepositoryRecords>,collectionId='local-user') {
  return createStructuredStudyRepository<KanjiRepositoryRecords,KanjiInput,'kanjiRevision'>(repo,collectionId,{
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
}
