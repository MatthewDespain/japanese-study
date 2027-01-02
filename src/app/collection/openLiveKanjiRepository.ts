import { LOCAL_PROFILE, requireLocalProfile } from '../../shared/profile/domain/localProfile'
import type { ActiveProfile } from '../../shared/profile/domain/profileTypes'
import { openIndexedDbRepository } from '../../shared/storage/repository/indexeddb/indexedDbRepository'
import { connectKanjiRepository } from '../../features/kanji/storage/openKanjiRepository'
import type { KanjiRepositoryRecords } from '../../features/kanji/storage/kanjiRecords'
import { captureActiveCollectionAuthority, COLLECTION_AUTHORITY_LOCK } from './collectionAuthority'

export async function openLiveKanjiRepository(profile:ActiveProfile=LOCAL_PROFILE) {
  const {collectionId}=requireLocalProfile(profile)
  if(!navigator.locks)throw new Error('Kanji storage requires Web Locks on a secure browser origin.')
  const exclusive=<T>(work:()=>Promise<T>)=>navigator.locks.request(COLLECTION_AUTHORITY_LOCK,work)
  return exclusive(async()=>{
    const assert=await captureActiveCollectionAuthority(localStorage,profile)
    const repo=await openIndexedDbRepository<KanjiRepositoryRecords>({existingOnly:true})
    return connectKanjiRepository(repo,{assert,exclusive},collectionId)
  })
}
