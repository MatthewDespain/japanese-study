
import { Fragment } from 'react'

import {
  parseFurigana,
  getPlainReading
} from './furigana'

interface FuriganaTextProps {
  japanese: string
  furigana: string
  showFurigana?: boolean
}

function FuriganaText({
  japanese,
  furigana,
  showFurigana = true
}: FuriganaTextProps) {
  if (
    !showFurigana ||
    !furigana.trim()
  ) {

    return (
      <span lang="ja">
        {japanese}
      </span>
    )
  }

  const segments = parseFurigana(
    japanese,
    furigana
  )

  // Fallback for legacy vocabulary entries.
  if (!segments) {
    return (
      <ruby lang="ja" className="furigana-text">
        {japanese}
        <rt>{getPlainReading(furigana)}</rt>
      </ruby>
    )
  }

  return (
    <span lang="ja" className="furigana-text">
      {segments.map((segment, index) =>
        segment.reading ? (
          <ruby key={index}>
            {segment.text}
            <rt>{segment.reading}</rt>
          </ruby>
        ) : (
          <Fragment key={index}>
            {segment.text}
          </Fragment>
        )
      )}
    </span>
  )
}

export default FuriganaText
