import { RepositoryError } from '../../storage/repository/contracts'
import { idbRequest, storageError, transact } from '../../storage/repository/indexeddb/transactions'
import { requireLocalProfile } from '../../profile/domain/localProfile'
import type { ActiveProfile } from '../../profile/domain/profileTypes'
import type { ProfileRepository } from '../../profile/repository/profileRepository'
import type { SettingsRecoveryRepository } from './settingsRecoveryRepository'
import type { SettingsRepository } from './settingsRepository'
import { createUserDocumentPorts } from './userDocumentPorts'
import type { DocumentKey, DocumentStore } from './documentTransactions'
import { isIdentifier } from '../validation/valueValidation'

export const USER_SETTINGS_DATABASE_NAME = 'japanese-study-user-settings'
export const USER_SETTINGS_DATABASE_VERSION = 1
export const DOCUMENT_STORE = 'documents'
export const OPERATION_STORE = 'operations'
const KEYS = {[DOCUMENT_STORE]:['userId','kind'],[OPERATION_STORE]:['userId','kind','operationId']}

function openDatabase(name:string):Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    if(!globalThis.indexedDB){reject(new RepositoryError('unavailable','IndexedDB unavailable'));return}
    let abandoned=false
    let upgradeError:unknown
    let request:IDBOpenDBRequest
    try{request=indexedDB.open(name,USER_SETTINGS_DATABASE_VERSION)}
    catch(error){reject(storageError(error));return}
    request.onupgradeneeded=event=>{
      if(abandoned){request.transaction?.abort();return}
      try{
        if(event.oldVersion!==0) throw new RepositoryError('corrupt','Unsupported settings database upgrade')
        for(const [store,keyPath] of Object.entries(KEYS)) request.result.createObjectStore(store,{keyPath})
      }catch(error){upgradeError=error;request.transaction?.abort()}
    }
    request.onblocked=()=>{abandoned=true;reject(new RepositoryError('unavailable','Settings database upgrade blocked; close other connections and retry'))}
    request.onerror=()=>reject(storageError(upgradeError??request.error))
    request.onsuccess=()=>{if(abandoned)request.result.close();else resolve(request.result)}
  })
}
async function verifySchema(db:IDBDatabase){
  const names=Object.keys(KEYS) as (keyof typeof KEYS)[]
  if(db.version!==USER_SETTINGS_DATABASE_VERSION||db.objectStoreNames.length!==names.length||
    names.some(name=>!db.objectStoreNames.contains(name))) throw new RepositoryError('corrupt','Invalid settings database schema')
  await transact(db,names,'readonly',async tx=>{
    for(const name of names){
      const store=tx.objectStore(name)
      if(JSON.stringify(store.keyPath)!==JSON.stringify(KEYS[name])||store.autoIncrement||store.indexNames.length!==0)
        throw new RepositoryError('corrupt','Invalid settings store schema: '+name)
    }
  })
}
export interface UserSettingsConnection {
  readonly recovery: SettingsRecoveryRepository
  readonly profile: ProfileRepository
  readonly settings: SettingsRepository
  close():void
}
/** Trusted adapter for an explicitly scoped owner. Production entry point is
 * openLocalSettingsRepository; no remote authentication is implied. */
export async function openIndexedDbSettingsRepository(owner:string,options:{name?:string}={}):Promise<UserSettingsConnection>{
  if(!globalThis.crypto?.subtle||!globalThis.crypto?.randomUUID) throw new RepositoryError('unavailable','Secure context required')
  // Validate before opening/creating a database.
  if(!isIdentifier(owner)||!isIdentifier(options.name??USER_SETTINGS_DATABASE_NAME))
    throw new RepositoryError('invalid-request','Invalid settings owner or database name')
  const db=await openDatabase(options.name??USER_SETTINGS_DATABASE_NAME)
  let closed=false
  const close=()=>{closed=true;db.close()}
  db.onversionchange=close
  db.onclose=()=>{closed=true}
  try{await verifySchema(db);if(closed)throw new RepositoryError('unavailable','Settings database changed while opening')}
  catch(error){close();throw storageError(error)}
  const key=(scope:DocumentKey)=>[scope.userId,scope.kind]
  const ensureOpen=()=>{if(closed)throw new RepositoryError('unavailable','Settings repository closed')}
  const store:DocumentStore={
    async read(work){
      ensureOpen()
      return transact(db,[DOCUMENT_STORE],'readonly',tx=>work({
        getDocument:scope=>idbRequest(tx.objectStore(DOCUMENT_STORE).get(key(scope))),
      }))
    },
    async write(work){
      ensureOpen()
      return transact(db,[DOCUMENT_STORE,OPERATION_STORE],'readwrite',tx=>work({
        getDocument:scope=>idbRequest(tx.objectStore(DOCUMENT_STORE).get(key(scope))),
        getOperation:(scope,op)=>idbRequest(tx.objectStore(OPERATION_STORE).get([...key(scope),op])),
        putDocument:async row=>{await idbRequest(tx.objectStore(DOCUMENT_STORE).put(row))},
        addOperation:async row=>{await idbRequest(tx.objectStore(OPERATION_STORE).add(row))},
      }))
    },
  }
  return {close,...createUserDocumentPorts(store,owner)}
}
export async function openLocalSettingsRepository(profile:ActiveProfile):Promise<UserSettingsConnection>{
  return openIndexedDbSettingsRepository(requireLocalProfile(profile).userId)
}
