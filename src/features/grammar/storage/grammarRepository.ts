import type { GrammarInput } from '../types/grammar'
import { validateGrammarInput } from '../domain/grammarValidation'
import { normalizeGrammarName } from '../domain/grammarIdentity'
import { RepositoryError } from '../../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository, RepositoryRevision, RepositoryScope } from '../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../shared/storage/repository/indexeddb/requestDigest'
import { createStructuredStudyRepository } from '../../../shared/storage/repository/structuredStudyRepository'
import type { StructuredStudyCreateInput } from '../../../shared/storage/repository/structuredStudyRepository'
import { readSharedFolderAuthority } from '../../../shared/folders/repository/sharedFolderAuthority'
import { createGrammarReviewDay } from '../study/review/grammarReview'
import { localReviewDay } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import { createGrammarCard, GRAMMAR_RECALL_DIRECTIONS, GRAMMAR_SETTINGS, validateStoredGrammarCards, validateStoredGrammarEntry, validateStoredGrammarSettings } from './grammarRecords'
import type { GrammarRepositoryRecords } from './grammarRecords'

export interface GrammarRevision { grammarRevision:RepositoryRevision; folderRevision:string }
export type GrammarCreateInput = StructuredStudyCreateInput<GrammarInput>
export type GrammarEditInput = GrammarCreateInput
const invalid=(message:string):never=>{throw new RepositoryError('invalid-request',message)}
const corrupt=(message:string):never=>{throw new RepositoryError('corrupt',message)}
const validTime=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&Number.isFinite(new Date(v).getTime())
const pin=(expected:GrammarRevision):GrammarRevision=>({grammarRevision:expected.grammarRevision,folderRevision:expected.folderRevision})

export function createGrammarRepository(repo:MultiScopeStudyRepository<GrammarRepositoryRecords>,collectionId='local-user') {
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
  /** Fetch only the current local calendar day's counter and settings, pinned
   * to the already verified snapshot. Never hydrate historical events. */
  async function readReviewDay(expected:GrammarRevision, now:number) {
    const revision=pin(expected)
    if(!validTime(now))invalid('Invalid review timestamp.')
    const day=localReviewDay(now)
    const authority=await readSharedFolderAuthority(repo,collectionId)
    if(!authority||authority.revision!==revision.folderRevision)throw new RepositoryError('conflict','Shared hierarchy changed. Reload Grammar.')
    const [settings,usage]=await Promise.all([
      repo.read(scope,'settings',{kind:'keys',ids:['study']},revision.grammarRevision),
      repo.read(scope,'dailyUsage',{kind:'keys',ids:[day]},revision.grammarRevision),
    ])
    if(revision.grammarRevision===null?(settings.records.length!==0||usage.records.length!==0):settings.records.length!==1)corrupt('Invalid Grammar review settings or usage.')
    if(usage.records.length>1)corrupt('Duplicate Grammar daily usage.')
    if(settings.records[0])validateStoredGrammarSettings(settings.records[0])
    await repo.read({collectionId,feature:'folders'},'settings',{kind:'keys',ids:[]},revision.folderRevision)
    await repo.read(scope,'settings',{kind:'keys',ids:[]},revision.grammarRevision)
    return createGrammarReviewDay(now,usage.records[0]??null,settings.records[0])
  }
  return {...library,readReviewDay}
}
