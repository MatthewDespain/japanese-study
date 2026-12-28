import Kanji from '../features/kanji/Kanji'
import { openLiveKanjiRepository } from './collection/openLiveKanjiRepository'

export default function KanjiRoute() {
  return <Kanji openStorage={openLiveKanjiRepository}/>
}
