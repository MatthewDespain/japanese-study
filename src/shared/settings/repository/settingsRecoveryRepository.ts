import { RepositoryError } from '../../storage/repository/contracts'
import type { RepositoryRevision, RepositoryReceipt } from '../../storage/repository/contracts'
import { canonicalJson, requestDigest } from '../../storage/repository/indexeddb/requestDigest'
import { isIdentifier, record } from '../validation/valueValidation'
import { decodeDocument, readDocument, RECOVERY_KIND } from './documentTransactions'
import type { DocumentKind, Documents, DocumentReader, DocumentStore } from './documentTransactions'

export const RECOVERY_DOCUMENT_KINDS=['profile','user','device','session'] as const
export type RecoveryDocuments={ [K in DocumentKind]: Documents[K]|null }
export type RecoveryRevisions={ [K in DocumentKind]: RepositoryRevision } & {epoch:RepositoryRevision}
export interface SettingsRecoverySnapshot {
  documents:RecoveryDocuments
  revisions:RecoveryRevisions
}
export interface SettingsRecoveryRequest {
  readonly userId:string
  readonly operationId:string
  readonly expected:RecoveryRevisions
  /** Null means omitted/preserve destination, never delete. */
  readonly documents:RecoveryDocuments
}
export interface SettingsRecoveryRepository {
  capture(userId:string):Promise<SettingsRecoverySnapshot>
  restore(request:SettingsRecoveryRequest):Promise<RepositoryReceipt>
}
const equal=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const validRevision=(value:unknown)=>value===null||isIdentifier(value)
const exactKeys=(value:unknown,keys:readonly string[])=>{
  const r=record(value)
  return Object.keys(r).length===keys.length&&keys.every(key=>Object.hasOwn(r,key))
}
export function validateRecoveryDocuments(value:unknown,owner:string):RecoveryDocuments{
  if(!exactKeys(value,RECOVERY_DOCUMENT_KINDS)||!isIdentifier(owner))throw new RepositoryError('invalid-request','Invalid backup settings document set')
  const raw=record(value)
  const result={} as RecoveryDocuments
  function read<K extends DocumentKind>(kind:K){
    const input=raw[kind]
    if(input===null){result[kind]=null;return}
    const decoded=decodeDocument(kind,input,owner)
    if(!equal(decoded,input))throw new RepositoryError('invalid-request','Noncanonical backup settings: '+kind)
    result[kind]=decoded
  }
  for(const kind of RECOVERY_DOCUMENT_KINDS)read(kind)
  return result
}
async function capture(reader:DocumentReader,owner:string):Promise<SettingsRecoverySnapshot>{
  const documents={} as RecoveryDocuments
  const revisions={} as RecoveryRevisions
  async function read<K extends DocumentKind>(kind:K){
    const key={userId:owner,kind}
    const row=readDocument(await reader.getDocument(key),key)
    documents[kind]=row.document
    revisions[kind]=row.revision
  }
  for(const kind of RECOVERY_DOCUMENT_KINDS)await read(kind)
  const raw=await reader.getDocument({userId:owner,kind:RECOVERY_KIND})
  if(raw===undefined)revisions.epoch=null
  else{
    const row=record(raw)
    if(row.userId!==owner||row.kind!==RECOVERY_KIND||!isIdentifier(row.revision)||row.document!==null)
      throw new RepositoryError('corrupt','Invalid settings recovery epoch')
    revisions.epoch=row.revision
  }
  return {documents,revisions}
}
/** Admin/recovery port. The live caller must hold the exclusive recovery
 * lease. Every document, revision guard, recovery epoch and receipt is in
 * one transaction. No schema upgrade: the marker uses a reserved key. */
export function createSettingsRecoveryRepository(store:DocumentStore,owner:string):SettingsRecoveryRepository{
  function checkOwner(userId:string){
    if(userId!==owner||!isIdentifier(owner))throw new RepositoryError('invalid-request','Foreign recovery owner')
  }
  return {
    async capture(userId){
      checkOwner(userId)
      return store.read(reader=>capture(reader,owner))
    },
    async restore(request){
      const {userId,operationId}=request
      checkOwner(userId)
      if(!isIdentifier(operationId)||!exactKeys(request.expected,[...RECOVERY_DOCUMENT_KINDS,'epoch'])||!Object.values(request.expected).every(validRevision))
        throw new RepositoryError('invalid-request','Invalid recovery revision or operation ID')
      const expected=structuredClone(request.expected)
      const documents=validateRecoveryDocuments(request.documents,owner)
      if(RECOVERY_DOCUMENT_KINDS.every(kind=>documents[kind]===null))throw new RepositoryError('invalid-request','No settings documents to restore')
      const digest=await requestDigest(canonicalJson({userId,operationId,expected,documents}))
      const epoch=crypto.randomUUID()
      const key={userId,kind:RECOVERY_KIND}
      return store.write(async tx=>{
        const previous=await tx.getOperation(key,operationId)
        if(previous!==undefined){
          const receipt=record(previous)
          if(receipt.userId!==owner||receipt.kind!==RECOVERY_KIND||receipt.operationId!==operationId||
            !isIdentifier(receipt.revision)||typeof receipt.digest!=='string'||!/^[a-f0-9]{64}$/.test(receipt.digest))
            throw new RepositoryError('corrupt','Invalid recovery receipt')
          if(receipt.digest!==digest)throw new RepositoryError('operation-id-reused','Recovery operation ID already used')
          return {operationId,revision:receipt.revision,replayed:true}
        }
        const current=await capture(tx,owner)
        if(!equal(current.revisions,expected))throw new RepositoryError('conflict','Settings changed since restore preview')
        for(const kind of RECOVERY_DOCUMENT_KINDS){
          const document=documents[kind]
          if(document===null||equal(document,current.documents[kind]))continue
          // Exact profile recovery intentionally restores its saved timestamps;
          // ordinary profile edits still cannot change createdAt or regress time.
          await tx.putDocument({userId,kind,revision:crypto.randomUUID(),document})
        }
        // Invalidate any pre-restore browser journal even for identical values.
        await tx.putDocument({...key,revision:epoch,document:null})
        await tx.addOperation({...key,operationId,digest,revision:epoch})
        return {operationId,revision:epoch,replayed:false}
      })
    },
  }
}
