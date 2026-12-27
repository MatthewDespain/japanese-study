import { waitForGrammarReviewTestDeletion } from './grammarReviewTestCleanup'

/** Simulate the native request life cycle in the Node regression runner. */
export async function runGrammarReviewTestCleanupTests(){
  let passed=0,failed=0
  function check(label:string,ok:boolean){if(ok)passed++;else{failed++;console.error(label)}}
  function fixture(){
    const request={onsuccess:null,onerror:null,onblocked:null,error:null} as unknown as IDBOpenDBRequest
    return {request,success:()=>request.onsuccess?.call(request,new Event('success')),
      blocked:()=>request.onblocked?.call(request,new Event('blocked') as IDBVersionChangeEvent),
      error:()=>request.onerror?.call(request,new Event('error'))}
  }
  const direct=fixture()
  const directDone=waitForGrammarReviewTestDeletion(direct.request,'direct',100)
  direct.success()
  check('Immediate successful deletion confirmed',await directDone.then(()=>true,()=>false))
  const transient=fixture()
  let settled=false
  const transientDone=waitForGrammarReviewTestDeletion(transient.request,'transient',100).then(()=>{settled=true;return true},()=>{settled=true;return false})
  transient.blocked()
  await Promise.resolve()
  check('Blocked event does not immediately settle deletion',!settled)
  transient.success()
  check('Transient blocked event followed by success is accepted',await transientDone)
  const stuck=fixture()
  const stuckDone=waitForGrammarReviewTestDeletion(stuck.request,'stuck',5).then(()=>'',error=>String(error))
  stuck.blocked()
  check('Permanent blocker remains a failure',(await stuckDone).includes('database still blocked'))
  const silent=fixture()
  check('Missing confirmation remains a failure',(await waitForGrammarReviewTestDeletion(silent.request,'silent',5).then(()=>'',error=>String(error))).includes('no deletion confirmation'))
  const broken=fixture()
  const brokenDone=waitForGrammarReviewTestDeletion(broken.request,'broken',100).then(()=>'',error=>String(error))
  broken.error()
  check('Native error remains a failure',(await brokenDone).includes('deletion failed'))
  return {passed,failed}
}
