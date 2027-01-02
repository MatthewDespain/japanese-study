import { RepositoryError } from '../../storage/repository/contracts'
import type { RepositoryReceipt, RepositoryRevision } from '../../storage/repository/contracts'
import { canonicalJson, requestDigest } from '../../storage/repository/indexeddb/requestDigest'
import { decodeProfile } from '../../profile/domain/profileValidation'
import type { ProfileDocument } from '../../profile/domain/profileTypes'
import { decodeSettingsDocument, normalizeUserSettings, normalizeDeviceSettings, normalizeSessionSettings } from '../validation/settingsValidation'
import { isIdentifier, record } from '../validation/valueValidation'
import type { SettingsDocuments } from './settingsRepository'

export type Documents = SettingsDocuments & {profile: ProfileDocument}
export type DocumentKind = keyof Documents
export const RECOVERY_KIND = '@recovery' as const
export interface DocumentKey { readonly userId: string; readonly kind: DocumentKind | typeof RECOVERY_KIND }
export interface DocumentWrite<K extends DocumentKind> {
  readonly userId: string
  readonly kind: K
  readonly expectedRevision: RepositoryRevision
  readonly operationId: string
  readonly document: Documents[K]
}
export interface StoredDocument extends DocumentKey { revision: string; document: unknown }
export interface StoredOperation extends DocumentKey { operationId: string; digest: string; revision: string }

/** Internal transactional port, shared by the real IndexedDB adapter and tests.
 * Read/commit must execute within a single transaction respectively. */
export interface DocumentReader {
  getDocument(key: DocumentKey): Promise<unknown>
}
export interface DocumentTransaction extends DocumentReader {
  getOperation(key: DocumentKey, operationId: string): Promise<unknown>
  putDocument(row: StoredDocument): Promise<void>
  addOperation(row: StoredOperation): Promise<void>
}
export interface DocumentStore {
  read<T>(work: (reader: DocumentReader) => Promise<T>): Promise<T>
  write<T>(work: (transaction: DocumentTransaction) => Promise<T>): Promise<T>
}

const KINDS: readonly DocumentKind[] = ['profile','user','device','session']
const DIGEST = /^[0-9a-f]{64}$/
function validateKey(key: DocumentKey, owner: string) {
  if (!isIdentifier(owner) || key.userId !== owner || !KINDS.includes(key.kind as DocumentKind))
    throw new RepositoryError('invalid-request','Invalid settings scope or owner')
}
export function decodeDocument<K extends DocumentKind>(kind: K, value: unknown, owner: string): Documents[K] {
  // Stable fallback for malformed historical timestamps; never derive a different
  // normalization or request digest from the current wall clock.
  switch(kind) {
    case 'profile': return decodeProfile(value,owner,0) as Documents[K]
    case 'user': return decodeSettingsDocument(value,owner,normalizeUserSettings) as Documents[K]
    case 'device': return decodeSettingsDocument(value,owner,normalizeDeviceSettings) as Documents[K]
    case 'session': return decodeSettingsDocument(value,owner,normalizeSessionSettings) as Documents[K]
  }
  throw new RepositoryError('invalid-request','Unknown settings document kind')
}
export function readDocument<K extends DocumentKind>(raw: unknown, key: {userId:string;kind:K}) {
  if (raw === undefined) return {revision:null,document:null}
  const row=record(raw)
  if(row.userId!==key.userId || row.kind!==key.kind || !isIdentifier(row.revision))
    throw new RepositoryError('corrupt','Invalid stored settings revision or scope')
  try {
    return {revision:row.revision,document:decodeDocument(key.kind,row.document,key.userId)}
  } catch {
    throw new RepositoryError('corrupt','Invalid stored settings document, version or owner')
  }
}

export function createDocumentRepository(store:DocumentStore, owner:string, newRevision:()=>string=()=>crypto.randomUUID()) {
  if (!isIdentifier(owner)) throw new RepositoryError('invalid-request','Invalid settings owner')
  return {
    async read<K extends DocumentKind>(userId:string,kind:K):Promise<{revision:RepositoryRevision;document:Documents[K]|null}> {
      const key={userId,kind}
      validateKey(key,owner)
      return store.read(async reader=>readDocument(await reader.getDocument(key),key))
    },
    async commit<K extends DocumentKind>(request:DocumentWrite<K>):Promise<RepositoryReceipt> {
      const {userId,kind,expectedRevision,operationId}=request
      const key={userId,kind}
      validateKey(key,owner)
      if (!isIdentifier(operationId) || (expectedRevision!==null&&!isIdentifier(expectedRevision)))
        throw new RepositoryError('invalid-request','Invalid revision or operation ID')
      let document: Documents[K]
      let serialized: string
      try {
        // Rebuild a fresh typed document. Reject invalid writes instead of
        // silently replacing them with defaults. Reads remain tolerant of
        // known-version missing/invalid fields per the S.2A rules.
        document=decodeDocument(kind,request.document,userId)
        if(canonicalJson(document)!==canonicalJson(request.document)) throw new Error('Noncanonical document')
        serialized=canonicalJson({userId,kind,expectedRevision,operationId,document})
      } catch {
        throw new RepositoryError('invalid-request','Invalid or noncanonical settings document')
      }
      const digest=await requestDigest(serialized)
      const revision=newRevision()
      if(!isIdentifier(revision)) throw new RepositoryError('unavailable','Could not create a revision')
      return store.write(async tx=>{
        const raw=await tx.getOperation(key,operationId)
        if(raw!==undefined){
          const receipt=record(raw)
          if(receipt.userId!==userId||receipt.kind!==kind||receipt.operationId!==operationId||
            typeof receipt.digest!=='string'||!DIGEST.test(receipt.digest)||!isIdentifier(receipt.revision))
            throw new RepositoryError('corrupt','Invalid settings operation receipt')
          if(receipt.digest!==digest) throw new RepositoryError('operation-id-reused','Settings operation ID already used')
          return {revision:receipt.revision,operationId,replayed:true}
        }
        const current=readDocument(await tx.getDocument(key),key)
        if(current.revision!==expectedRevision) throw new RepositoryError('conflict','Settings revision changed; reload before saving')
        if(kind==='profile' && current.document){
          const prior=(current.document as ProfileDocument).profile
          const next=(document as ProfileDocument).profile
          if(next.createdAt!==prior.createdAt||next.updatedAt<prior.updatedAt)
            throw new RepositoryError('invalid-request','Profile timestamps cannot move backwards or change creation time')
        }
        await tx.putDocument({...key,revision,document})
        await tx.addOperation({...key,operationId,digest,revision})
        return {revision,operationId,replayed:false}
      })
    },
  }
}
