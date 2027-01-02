import { useCallback } from 'react'
import { useActiveProfile } from '../shared/profile/context/activeProfileContext'
import Kanji from '../features/kanji/Kanji'
import { openLiveKanjiRepository } from './collection/openLiveKanjiRepository'

export default function KanjiRoute() {
  const profile=useActiveProfile()
  const openStorage=useCallback(()=>openLiveKanjiRepository(profile),[profile])
  return <Kanji openStorage={openStorage}/>
}
