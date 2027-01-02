import { LOCAL_COLLECTION_ID } from '../../../shared/profile/domain/localProfile'
import type { GrammarInput } from '../types/grammar'
import { validateGrammarInput } from '../domain/grammarValidation'
import { normalizeGrammarName } from '../domain/grammarIdentity'
import { RepositoryError } from '../../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository, RepositoryRevision, RepositoryScope } from '../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../shared/storage/repository/indexeddb/requestDigest'
import { createStructuredStudyRepository } from '../../../shared/storage/repository/structuredStudyRepository'
import type { StructuredStudyCreateInput } from '../../../shared/storage/repository/structuredStudyRepository'
import { readStructuredReviewDay } from '../../../shared/storage/repository/structuredReviewDay'
import { createGrammarReviewDay } from '../study/review/grammarReview'
import { createGrammarCard, GRAMMAR_RECALL_DIRECTIONS, GRAMMAR_SETTINGS, validateStoredGrammarCards, validateStoredGrammarEntry, validateStoredGrammarSettings } from './grammarRecords'
import type { GrammarRepositoryRecords } from './grammarRecords'

export interface GrammarRevision { grammarRevision:RepositoryRevision; folderRevision:string }
export type GrammarCreateInput = StructuredStudyCreateInput<GrammarInput>
export type GrammarEditInput = GrammarCreateInput
const invalid=(message:string):never=>{throw new RepositoryError('invalid-request',message)}

export function createGrammarRepository(repo:MultiScopeStudyRepository<GrammarRepositoryRecords>,collectionId=LOCAL_COLLECTION_ID) {
  const scope:RepositoryScope={collectionId,feature:'grammar'}
  const library=createStructuredStudyRepository<GrammarRepositoryRecords,GrammarInput,'grammarRevision'>(repo,collectionId,{
    feature:'grammar',label:'Grammar',revisionKey:'grammarRevision',identityLabel:'name',initialSettings:GRAMMAR_SETTINGS,
    validateEntry:validateStoredGrammarEntry,validateCards:validateStoredGrammarCards,validateSettings:validateStoredGrammarSettings,
    entryKey:entry=>normalizeGrammarName(entry.grammar),
    normalize(input,entries,excludeId){
      const result=validateGrammarInput(input,entries,excludeId)
      if(!result.ok)return invalid(result.issues.map(i=>i.path+': '+i.message).join('; '))
      delete result.value.japaneseAnswer
      return result.value
    },
    createEntry:(input,id,now)=>({...input,id,createdAt:now,updatedAt:now,position:0}),
    editEntry(input,before,now){
      const {position,id,createdAt,updatedAt,...oldInput}=before
      return {...input,id,position,createdAt,updatedAt:canonicalJson(input)===canonicalJson(oldInput)?updatedAt:now}
    },
    updatedAt:entry=>entry.updatedAt,
    createCards:(id,now)=>GRAMMAR_RECALL_DIRECTIONS.map(direction=>createGrammarCard(id,direction,now,0))
  })
  function readReviewDay(expected: GrammarRevision, now: number) {
    return readStructuredReviewDay(repo, scope, 'Grammar', { revision: expected.grammarRevision, folderRevision: expected.folderRevision }, now, validateStoredGrammarSettings, createGrammarReviewDay)
  }
  return {...library,readReviewDay}
}
