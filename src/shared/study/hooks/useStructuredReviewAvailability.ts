import { useFlaggedOnly } from '../../folders/folderPanePreferences'
import { useEffect, useState } from 'react'
import { localReviewDay } from '../scheduling/eligibility/dailyLimits'
import type { Sm2ReviewDay } from '../review/structuredSm2Review'

type RevisionedSource={folderRevision:string}
type DeadlinePool={nextAt:number}
type PoolCache<S,P>=(source:S,selection:readonly string[],context:Sm2ReviewDay,now:number,flaggedOnly?:boolean)=>P
export type StructuredReviewAvailability<P> =
  | { kind:'loading'; now:number }
  | { kind:'error'; now:number; message:string }
  | { kind:'ready'|'refreshing'; now:number; context:Sm2ReviewDay; pool:P }
export type StructuredDayRead<S> = {key:string;context:Sm2ReviewDay;snapshot:S}|{key:string;message:string}

/** Read only the revision-pinned local day, not history. One availability
 * projection feeds the header, folder counts, review queue and completion.
 * A stale asynchronous read can never publish against a new revision/day. */
export function structuredReviewDayKey(moduleRevision: string|null, folderRevision: string, day: string, refresh: number) {
  return JSON.stringify([moduleRevision,folderRevision,day,refresh])
}
/** Pure selection of the current verified day or a read-only presentation of
 * the previous same-day result. Keeping this separate makes stale-state
 * behavior testable without a live database. */
export function resolveStructuredReviewAvailability<S extends RevisionedSource,P extends DeadlinePool>(snapshot: S | undefined, selection: readonly string[], now: number, key: string | null, read: StructuredDayRead<S> | null, blocked: boolean, cache: PoolCache<S,P>, label: string, flaggedOnly = false): StructuredReviewAvailability<P> {
  let availability:StructuredReviewAvailability<P>={kind:'loading',now}
  if(blocked)availability={kind:'error',now,message:`${label} storage requires reload before reviewing.`}
  else if(snapshot&&key!==null&&read?.key===key){
    if('message' in read)availability={kind:'error',now,message:read.message}
    else {
      try{availability={kind:'ready',now,context:read.context,pool:cache(snapshot,selection,read.context,now,flaggedOnly)}}
      catch(error){availability={kind:'error',now,message:error instanceof Error?error.message:String(error)}}
    }
  }
  else if(snapshot && read && 'context' in read && read.context.day===localReviewDay(now) && read.snapshot.folderRevision===snapshot.folderRevision) {
    // Retain the last verified same-day presentation while re-reading the day.
    // It is not an authorization to rate, undo or mutate metadata.
    try { availability={kind:'refreshing',now,context:read.context,pool:cache(read.snapshot,selection,read.context,now,flaggedOnly)} }
    catch(error){availability={kind:'error',now,message:error instanceof Error?error.message:String(error)}}
  }
  return availability
}
export function useStructuredReviewAvailability<K extends string,S extends RevisionedSource & Record<K,string|null>,P extends DeadlinePool>(snapshot: S | undefined, selection: readonly string[], readDay: (revision:Record<K,string|null>&{folderRevision:string},now:number)=>Promise<Sm2ReviewDay>, blocked: boolean, pending: boolean, revisionKey:K, label:string, createCache:()=>PoolCache<S,P>): StructuredReviewAvailability<P> {
  const flaggedOnly=useFlaggedOnly()
  const [now,setNow] = useState(Date.now)
  const [refresh,setRefresh] = useState(0)
  const [read,setRead] = useState<StructuredDayRead<S>|null>(null)
  const [cache] = useState(createCache)
  const moduleRevision = snapshot?.[revisionKey]
  const folderRevision = snapshot?.folderRevision
  const day=localReviewDay(now)
  const key=moduleRevision!==undefined&&folderRevision!==undefined ? structuredReviewDayKey(moduleRevision,folderRevision,day,refresh) : null
  // Read again when focus returns, including after cross-tab writes or sleep.
  useEffect(()=>{
    const focus=()=>{setNow(Date.now());setRefresh(n=>n+1)}
    const visibility=()=>{if(document.visibilityState==='visible')focus()}
    window.addEventListener('focus',focus)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',visibility)}
  },[])
  useEffect(()=>{
    if(!snapshot||key===null||moduleRevision===undefined||folderRevision===undefined||blocked||pending)return
    let active=true
    const at=Date.now()
    // A timer/focus event will publish a new day key; never read yesterday's row.
    if(localReviewDay(at)!==day){const timer=window.setTimeout(()=>setNow(Date.now()),0);return ()=>window.clearTimeout(timer)}
    readDay({[revisionKey]:moduleRevision,folderRevision} as Record<K,string|null>&{folderRevision:string},at).then(context=>{
      if(active){setRead({key,context,snapshot});setNow(Date.now())}
    },error=>{if(active)setRead({key,message:error instanceof Error?error.message:String(error)})})
    return ()=>{active=false}
  },[key,moduleRevision,folderRevision,day,blocked,pending,readDay,snapshot,revisionKey])
  const availability=resolveStructuredReviewAvailability(snapshot,selection,now,key,read,blocked,cache,label,flaggedOnly)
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
