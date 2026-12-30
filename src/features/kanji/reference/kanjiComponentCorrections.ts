/** Reviewed presentation-only labels for otherwise unidentified source groups.
 * Match the containing kanji AND exact one-based stroke set. Never override a
 * label supplied by KanjiVG, infer other labels, or modify the source geometry. */
export interface KanjiComponentCorrection {
  readonly character:string
  readonly strokes:readonly number[]
  readonly element:string
  readonly source:string
  readonly reason:string
}
export const KANJI_COMPONENT_CORRECTIONS:readonly KanjiComponentCorrection[] = [
  {
    character:'毎',
    strokes:[1,2],
    element:'𠂉',
    source:'https://jlptbenkyo.com/japanese-kanji/%E6%AF%8E-kanji-meaning/',
    reason:'The upper two-stroke shape of 毎 is identified as 𠂉; only label the exact unlabelled stroke group.'
  },
  {
    character:'父',
    strokes:[1,2],
    element:'八',
    source:'https://japanese-words.org/en/kanji/view/2417',
    reason:'Upper pair of strokes in the four-stroke form of 父 resembles 八.'
  },
  {
    character:'父',
    strokes:[3,4],
    element:'乂',
    source:'https://japanese-words.org/en/kanji/view/2417',
    reason:'Lower crossing pair of strokes in 父 corresponds to 乂.'
  }
]
