import { useEffect, useState } from 'react'
import { localReviewDay } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import type { GrammarSnapshot, useGrammarLibrary } from '../../library/hooks/useGrammarLibrary'
import type { GrammarReviewDay } from '../review/grammarReview'
import { createGrammarReviewPoolCache } from '../adapters/grammarReviewPool'
import type { getGrammarReviewPool } from '../adapters/grammarReviewPool'

type ReadDay = ReturnType<typeof useGrammarLibrary>['readReviewDay']
export type GrammarReviewAvailability =
  | { kind: 'loading'; now: number }
  | { kind: 'error'; now: number; message: string }
  | { kind: 'ready' | 'refreshing'; now: number; context: GrammarReviewDay; pool: ReturnType<typeof getGrammarReviewPool> }

export type DayRead = { key: string; context: GrammarReviewDay; snapshot: GrammarSnapshot } | { key: string; message: string }

/** Read only the revision-pinned local day, not history. One availability
 * projection feeds the header, folder counts, review queue and completion.
 * A stale asynchronous read can never publish against a new revision/day. */
export function grammarReviewDayKey(grammarRevision: string|null, folderRevision: string, day: string, refresh: number) {
  return JSON.stringify([grammarRevision,folderRevision,day,refresh])
}
/** Pure selection of the current verified day or a read-only presentation of
 * the previous same-day result. Keeping this separate makes stale-state
 * behavior testable without a live database. */
export function resolveGrammarReviewAvailability(snapshot: GrammarSnapshot | undefined, selection: readonly string[], now: number, key: string | null, read: DayRead | null, blocked: boolean, cache: ReturnType<typeof createGrammarReviewPoolCache>): GrammarReviewAvailability {
  let availability:GrammarReviewAvailability={kind:'loading',now}
  if(blocked)availability={kind:'error',now,message:'Grammar storage requires reload before reviewing.'}
  else if(snapshot&&key!==null&&read?.key===key){
    if('message' in read)availability={kind:'error',now,message:read.message}
    else {
      try{availability={kind:'ready',now,context:read.context,pool:cache(snapshot,selection,read.context,now)}}
      catch(error){availability={kind:'error',now,message:error instanceof Error?error.message:String(error)}}
    }
  }
  else if(snapshot && read && 'context' in read && read.context.day===localReviewDay(now) && read.snapshot.folderRevision===snapshot.folderRevision) {
    // Retain the last verified same-day presentation while re-reading the day.
    // It is not an authorization to rate, undo or mutate metadata.
    try { availability={kind:'refreshing',now,context:read.context,pool:cache(read.snapshot,selection,read.context,now)} }
    catch(error){availability={kind:'error',now,message:error instanceof Error?error.message:String(error)}}
  }
  return availability
}
export function useGrammarReviewAvailability(snapshot: GrammarSnapshot | undefined, selection: readonly string[], readDay: ReadDay, blocked: boolean, pending: boolean): GrammarReviewAvailability {
  const [now,setNow] = useState(Date.now)
  const [refresh,setRefresh] = useState(0)
  const [read,setRead] = useState<DayRead|null>(null)
  const [cache] = useState(createGrammarReviewPoolCache)
  const grammarRevision = snapshot?.grammarRevision
  const folderRevision = snapshot?.folderRevision
  const day=localReviewDay(now)
  const key=grammarRevision!==undefined&&folderRevision!==undefined ? grammarReviewDayKey(grammarRevision,folderRevision,day,refresh) : null
  // Read again when focus returns, including after cross-tab writes or sleep.
  useEffect(()=>{
    const focus=()=>{setNow(Date.now());setRefresh(n=>n+1)}
    const visibility=()=>{if(document.visibilityState==='visible')focus()}
    window.addEventListener('focus',focus)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',visibility)}
  },[])
  useEffect(()=>{
    if(!snapshot||key===null||grammarRevision===undefined||folderRevision===undefined||blocked||pending)return
    let active=true
    const at=Date.now()
    // A timer/focus event will publish a new day key; never read yesterday's row.
    if(localReviewDay(at)!==day){const timer=window.setTimeout(()=>setNow(Date.now()),0);return ()=>window.clearTimeout(timer)}
    readDay({grammarRevision,folderRevision},at).then(context=>{
      if(active){setRead({key,context,snapshot});setNow(Date.now())}
    },error=>{if(active)setRead({key,message:error instanceof Error?error.message:String(error)})})
    return ()=>{active=false}
  },[key,grammarRevision,folderRevision,day,blocked,pending,readDay,snapshot])
  const availability=resolveGrammarReviewAvailability(snapshot,selection,now,key,read,blocked,cache)
  const midnight=new Date(now);midnight.setHours(24,0,0,0)
  const nextAt=availability.kind==='ready'?availability.pool.nextAt:midnight.getTime()
  // No one-second collection scanning. A minute watchdog handles clock changes;
  // the exact nearest due/forecast/midnight boundary can wake us sooner.
  useEffect(()=>{
    const delay=Math.max(1,Math.min(60_000,nextAt-Date.now()))
    const timer=window.setTimeout(()=>setNow(Date.now()),delay)
    return ()=>window.clearTimeout(timer)
  },[nextAt,now])
  return availability
}
