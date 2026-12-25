import InlineFuriganaText from '../../../../shared/japanese/InlineFuriganaText'
import { Fragment } from 'react'

// Deliberately small safe Markdown subset; no HTML, links or executable markup.
// Parse emphasis before passing text nodes to the shared ruby renderer.
function Inline({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map((part,i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <strong key={i}><InlineFuriganaText text={part.slice(2,-2)} /></strong> :
    part.startsWith('*') && part.endsWith('*') && part.length > 2 ? <em key={i}><InlineFuriganaText text={part.slice(1,-1)} /></em> :
    <Fragment key={i}><InlineFuriganaText text={part} /></Fragment>)}</>
}
export default function GrammarExplanation({ text }: { text: string }) {
  const blocks: { kind: 'ul' | 'ol' | 'p'; lines: string[] }[] = []
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) { blocks.push({kind:'p',lines:[]}); continue }
    const bullet = /^\s*[-*]\s+(.+)$/.exec(line), number = /^\s*\d+\.\s+(.+)$/.exec(line)
    const kind = bullet ? 'ul' : number ? 'ol' : 'p'
    const content = bullet?.[1] ?? number?.[1] ?? line
    const previous = blocks.at(-1)
    if (kind !== 'p' && previous?.kind === kind) previous.lines.push(content)
    else blocks.push({kind,lines:[content]})
  }
  return <div className="grammar-explanation">{blocks.map((b,i) => b.kind === 'p' ? b.lines.length ? <p key={i}><Inline text={b.lines[0]} /></p> : null :
    <b.kind key={i}>{b.lines.map((line,j) => <li key={j}><Inline text={line} /></li>)}</b.kind>)}</div>
}
