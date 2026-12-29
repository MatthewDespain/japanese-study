import { useEffect, useState } from 'react'
import { localKanjiReference } from '../../reference/localKanjiReference'
import type { KanjiMetadata, KanjiReferenceProvider } from '../../reference/kanjiReferenceTypes'

type State={kind:'idle'}|{kind:'ready';catalog:ReadonlyMap<string,KanjiMetadata>}|{kind:'error';message:string}
/** Metadata only, and only when a nonempty library is sorted by grade.
 * This path never calls diagram() or preloads any pack. */
export function useKanjiGradeCatalog(enabled:boolean,provider:KanjiReferenceProvider=localKanjiReference) {
  const [state,setState]=useState<State>({kind:'idle'})
  useEffect(()=>{
    if(!enabled)return
    let active=true
    void provider.catalog().then(catalog=>{if(active)setState({kind:'ready',catalog})},
      error=>{if(active)setState({kind:'error',message:String(error)})})
    return ()=>{active=false}
  },[enabled,provider])
  return state
}
