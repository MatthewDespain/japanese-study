import { REPOSITORY_STORES, RepositoryError } from '../contracts'
import { INDEXES, PRIMARY_KEY, RECEIPT_STORE, REVISION_STORE, verifyOpenedSchema } from '../indexeddb/schema'
import type { RepositoryStore } from '../contracts'

/** Isolate transaction completion from timing of native IndexedDB events.
 * Browser tests separately exercise actual open/close/fence/delete cycles. */
function fixture() {
  const names = [...REPOSITORY_STORES, REVISION_STORE, RECEIPT_STORE]
  let transactions = 0
  const list = (values: string[]) => ({length:values.length,contains:(value:string)=>values.includes(value)})
  const tx = {
    oncomplete: null as (()=>void)|null,
    onabort: null as (()=>void)|null,
    error: null,
    abort() { this.onabort?.() },
    objectStore(name:string) {
      const indexes = name===REVISION_STORE||name===RECEIPT_STORE?{}:INDEXES[name as RepositoryStore]
      return {
        keyPath:name===REVISION_STORE?['c','f']:PRIMARY_KEY,
        autoIncrement:false,
        indexNames:list(Object.keys(indexes)),
        index(indexName:string) { return {keyPath:indexes[indexName],unique:true,multiEntry:false} }
      }
    }
  }
  const db = {
    objectStoreNames:list(names),
    transaction() { transactions++;return tx }
  }
  return {db:db as unknown as IDBDatabase,tx,count:()=>transactions}
}

export async function runSchemaLifecycleTests() {
  let passed=0
  const failures:string[]=[]
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else failures.push(label)}
  const first=fixture()
  let resolved=false
  const opening=verifyOpenedSchema(first.db).then(()=>{resolved=true})
  // Advance promise jobs without dispatching the transaction completion.
  await new Promise<void>(resolve=>queueMicrotask(resolve))
  check('Opening starts a single schema transaction',first.count()===1)
  check('Schema validity alone cannot publish a connection',!resolved)
  first.tx.oncomplete?.()
  await opening
  check('Opening completes only after transaction completion',resolved)
  const second=fixture()
  const aborted=verifyOpenedSchema(second.db).then(()=>false,error=>error instanceof RepositoryError&&error.code==='unavailable')
  second.tx.onabort?.()
  check('Schema transaction abort refuses opening',await aborted)
  const invalid={...fixture().db,objectStoreNames:{length:0,contains:()=>false}} as unknown as IDBDatabase
  check('Unexpected store names still fail as corruption',await verifyOpenedSchema(invalid).then(()=>false,error=>error instanceof RepositoryError&&error.code==='corrupt'))
  return {passed,failed:failures.length,failures}
}
