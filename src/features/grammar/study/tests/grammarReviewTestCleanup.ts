/** Native IDB close() marks a connection close-pending, not necessarily closed.
 * A blocked deletion may still succeed once the last transaction completes.
 * Do not treat blocked itself as a terminal event or hide a real test failure. */
export function waitForGrammarReviewTestDeletion(request: IDBOpenDBRequest, name: string, timeoutMs=15_000): Promise<void> {
  return new Promise((resolve,reject)=>{
    let blocked=false
    const timer=setTimeout(()=>{
      reject(new Error(`Grammar Review UI test cleanup timed out (${blocked?'database still blocked':'no deletion confirmation'}): ${name}`))
    },timeoutMs)
    request.onblocked=()=>{blocked=true}
    request.onsuccess=()=>{clearTimeout(timer);resolve()}
    request.onerror=()=>{clearTimeout(timer);reject(request.error??new Error(`Grammar Review UI test deletion failed: ${name}`))}
  })
}
