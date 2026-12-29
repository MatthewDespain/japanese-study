import { useEffect, useState } from 'react'
import { lookupKanjiDiagram, lookupKanjiMetadata } from '../kanjiReferenceProvider'
import type { KanjiDiagram, KanjiMetadata, KanjiReferenceProvider, ReferenceResult } from '../kanjiReferenceTypes'

export type ReferenceLoad<T> = {kind:'loading'} | ReferenceResult<T>
type Request<T> = {character:string; attempt:number; provider:KanjiReferenceProvider; result:ReferenceLoad<T>}

/** Only mounted expanded details use this hook. Independent lookups let
 * metadata survive a missing diagram (and vice versa). Ignore late results
 * after collapse, retry, character edit, or provider replacement. */
export function useKanjiReference(provider:KanjiReferenceProvider,character:string) {
  const [attempt,setAttempt]=useState(0)
  const [metadata,setMetadata]=useState<Request<KanjiMetadata>>()
  const [diagram,setDiagram]=useState<Request<KanjiDiagram>>()
  useEffect(()=>{
    let active=true
    void lookupKanjiMetadata(provider,character).then(result=>{
      if(active)setMetadata({character,attempt,provider,result})
    })
    void lookupKanjiDiagram(provider,character).then(result=>{
      if(active)setDiagram({character,attempt,provider,result})
    })
    return ()=>{active=false}
  },[provider,character,attempt])
  function current<T>(request:Request<T>|undefined):ReferenceLoad<T>{
    return request?.character===character&&request.attempt===attempt&&request.provider===provider?request.result:{kind:'loading'}
  }
  return {metadata:current(metadata),diagram:current(diagram),retry:()=>setAttempt(n=>n+1)}
}
