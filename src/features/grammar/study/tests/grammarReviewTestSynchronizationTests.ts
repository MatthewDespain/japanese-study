import { grammarMetadataTransitionSettled } from './grammarReviewTestSynchronization'
import type { MetadataTransitionObservation } from './grammarReviewTestSynchronization'

export function runGrammarReviewTestSynchronizationTests(){
  let passed=0,failed=0
  function check(label:string,ok:boolean){if(ok)passed++;else{failed++;console.error(label)}}
  const resume={label:'Resume',disabled:false},suspend={label:'Suspend',disabled:false}
  const settled:MetadataTransitionObservation={idle:true,globalDueCount:'1',sessionStatus:'0 reviewed · 1 eligible cards',controls:[suspend,resume]}
  check('Acknowledged suspension accepted independent of direction order',grammarMetadataTransitionSettled(settled,true)&&grammarMetadataTransitionSettled({...settled,controls:[resume,suspend]},true))
  check('In-flight storage mutation not settled',!grammarMetadataTransitionSettled({...settled,idle:false},true))
  check('Stale global due projection not settled',!grammarMetadataTransitionSettled({...settled,globalDueCount:'2'},true))
  check('Stale queue projection not settled',!grammarMetadataTransitionSettled({...settled,sessionStatus:'0 reviewed · 2 eligible cards'},true))
  check('Disabled controls not settled',!grammarMetadataTransitionSettled({...settled,controls:[resume,{...suspend,disabled:true}]},true))
  check('Resumption requires updated labels and both due counts',grammarMetadataTransitionSettled({...settled,globalDueCount:'2',sessionStatus:'0 reviewed · 2 eligible cards',controls:[suspend,suspend]},false)&&!grammarMetadataTransitionSettled(settled,false))
  return {passed,failed}
}
