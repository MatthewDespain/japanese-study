import { Fragment } from 'react'
import { parseInlineFurigana } from './inlineFurigana'

/** Embedded annotations, unlike the legacy two-field Vocabulary component.
 * Language can be inherited for mixed Japanese/English content. */
export default function InlineFuriganaText({ text, showFurigana = true, lang }: {
  text: string
  showFurigana?: boolean
  lang?: string
}) {
  return <span lang={lang} className="furigana-text">
    {parseInlineFurigana(text).map((segment, index) =>
      showFurigana && segment.reading
        ? <ruby key={index} lang="ja">{segment.text}<rt>{segment.reading}</rt></ruby>
        : <Fragment key={index}>{segment.text}</Fragment>
    )}
  </span>
}
