import { RepositoryError } from '../../../../shared/storage/repository/contracts'
import type { AsyncStudyRepository, MultiScopeStudyRepository, RepositoryRevision, RepositoryScope, RepositoryStore, RepositoryReadQuery, RepositoryReadResult, RepositoryCommit, RepositoryReceipt } from '../../../../shared/storage/repository/contracts'
import { validateRepositoryCommit } from '../../../../shared/storage/repository/validation'
import { readRepositoryPages } from '../../../../shared/storage/repository/readPages'
import { readSharedFolderAuthority, sharedFolderScope } from '../../../../shared/folders/repository/sharedFolderAuthority'
import { validateSharedFolderTree } from '../../../../shared/folders/repository/sharedFolderDomain'
import type { VocabularyRepositoryRecords } from '../migration/vocabularyMigration'
import { VOCABULARY_SCOPE } from './vocabularyRepositorySession'

type Records = VocabularyRepositoryRecords
type Repo = MultiScopeStudyRepository<Records>
export { readSharedFolderAuthority } from '../../../../shared/folders/repository/sharedFolderAuthority'
export type { SharedFolderMarker } from '../../../../shared/folders/repository/sharedFolderAuthority'
export const SHARED_FOLDER_SCOPE = sharedFolderScope()

const encode = (v:string,f:string)=>JSON.stringify([v,f])
function decode(revision: RepositoryRevision): [string,string] {
  if(revision===null)throw new RepositoryError('conflict','Shared Vocabulary scope is already initialized.')
  const result:unknown=JSON.parse(revision)
  if(!Array.isArray(result)||result.length!==2||result.some(v=>typeof v!=='string'||!v))throw new RepositoryError('invalid-request','Invalid shared Vocabulary revision.')
  return result as [string,string]
}
function requireVocabulary(scope:RepositoryScope) {
  if(scope.collectionId!==VOCABULARY_SCOPE.collectionId||scope.feature!==VOCABULARY_SCOPE.feature)throw new RepositoryError('invalid-request','Adapter is Vocabulary-only.')
}

/** Compatibility projection for the completed Vocabulary module. It never
 * persists private folder rows. A synthetic revision pins both physical scopes,
 * and every command uses one compare-and-commit across those scopes. */
export function createSharedVocabularyRepository(repo:Repo, guardOtherModules = false):AsyncStudyRepository<Records> {
  return {
    async read<K extends RepositoryStore>(scope:RepositoryScope, store:K, query:RepositoryReadQuery<K>, expected?:RepositoryRevision):Promise<RepositoryReadResult<Records[K]>> {
      requireVocabulary(scope)
      let revisions:[string,string]
      if(expected!==undefined) revisions=decode(expected)
      else {
        const v=await repo.read(VOCABULARY_SCOPE,'settings',{kind:'keys',ids:[]})
        const f=await readSharedFolderAuthority(repo)
        if(v.revision===null||!f)throw new Error('Shared Vocabulary is not initialized.')
        revisions=[v.revision,f.revision]
      }
      if(store==='folders') {
        const privateFolders=await repo.read(VOCABULARY_SCOPE,'folders',{kind:'page',filter:{kind:'all'},limit:1},revisions[0])
        if(privateFolders.records.length||privateFolders.nextCursor!==null)throw new Error('Private Vocabulary folders remain after activation.')
      }
      const isFolder=store==='folders'
      const read=await repo.read(isFolder?SHARED_FOLDER_SCOPE:VOCABULARY_SCOPE,store,query,revisions[isFolder?1:0])
      return {...read,revision:encode(...revisions)}
    },
    async commit(request:RepositoryCommit<Records>):Promise<RepositoryReceipt> {
      requireVocabulary(request.scope)
      validateRepositoryCommit(request)
      const [v,f]=decode(request.expectedRevision)
      const folderMutations=request.mutations.filter(m=>m.store==='folders')
      const vocabularyMutations=request.mutations.filter(m=>m.store!=='folders')
      // The user-facing Vocabulary confirmation currently counts Vocabulary only.
      // Until a cross-module confirmation is implemented, destructive hierarchy
      // changes must fail once another study module is initialized.
      const deleting=folderMutations.some(m=>m.kind==='delete')
      const receipt=await repo.commitAcrossScopes({collectionId:'local-user',operationId:'shared-vocabulary:'+request.operationId,participants:[
        {feature:'vocabulary',expectedRevision:v,mutations:vocabularyMutations},
        {feature:'folders',expectedRevision:f,mutations:folderMutations},
        ...(deleting || guardOtherModules?[
          {feature:'grammar',expectedRevision:null,mutations:[]},
          {feature:'kanji',expectedRevision:null,mutations:[]}
        ]:[])
      ]})
      const vr=receipt.revisions.find(r=>r.feature==='vocabulary')?.revision
      const fr=receipt.revisions.find(r=>r.feature==='folders')?.revision
      if(!vr||!fr) throw new Error('Invalid shared Vocabulary receipt.')
      return {operationId:request.operationId,revision:encode(vr,fr),replayed:receipt.replayed}
    }
  }
}

/** Validate the actual canonical tree, not merely the legacy view which can
 * normalize invalid topology. This is run on shared session initialization. */
export async function validateActiveSharedFolders(repo:Repo, authority:NonNullable<Awaited<ReturnType<typeof readSharedFolderAuthority>>>) {
  const records:Records['folders'][]=[]
  for await(const page of readRepositoryPages(repo,SHARED_FOLDER_SCOPE,'folders',{kind:'all'},authority.revision))records.push(...page)
  validateSharedFolderTree(records)
}
