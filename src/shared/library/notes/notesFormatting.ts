export type DescriptionFormat = 'bold' | 'italic' | 'bullet' | 'numbered'
/** Notes-only shortcuts; Ctrl+B applies bold and Ctrl+I applies italics. */
export function getNotesShortcut(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>): DescriptionFormat | null {
  if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return null
  const key = event.key.toLowerCase()
  return key === 'b' ? 'bold' : key === 'i' ? 'italic' : null
}

export interface FormattedDescription {
  value: string
  start: number
  end: number
}

/** Format a textarea selection without losing surrounding content.
 * Lists operate on whole touched lines; the caret is restored after the
 * new marker. A selection ending at the next line's start excludes that line. */
export function formatGrammarDescription(value: string, start: number, end: number, format: DescriptionFormat): FormattedDescription {
  if (format === 'bold' || format === 'italic') {
    const marker = format === 'bold' ? '**' : '*'
    const replacement = marker + value.slice(start,end) + marker
    return { value: value.slice(0,start)+replacement+value.slice(end), start: start+marker.length, end: end+marker.length }
  }
  const first = start === 0 ? 0 : value.lastIndexOf('\n',start-1)+1
  const probe = end > start && value[end-1] === '\n' ? end-1 : end
  const next = value.indexOf('\n',probe)
  const last = next === -1 ? value.length : next
  const lines = value.slice(first,last).split('\n')
  const previous = first > 0 ? value.slice(0,first-1).split('\n').at(-1) ?? '' : ''
  const previousNumber = /^\s*(\d+)\.\s+/.exec(previous)
  const base = previousNumber && Number.isSafeInteger(Number(previousNumber[1])+lines.length) ? Number(previousNumber[1])+1 : 1
  const formatted = lines.map((line,index) => {
    const old = /^\s*(?:[-*]|\d+\.)[ \t]+/.exec(line)?.[0] ?? ''
    const prefix = format === 'numbered' ? `${base+index}. ` : '- '
    return { old, prefix, text: prefix+line.slice(old.length) }
  })
  const replacement = formatted.map(line=>line.text).join('\n')
  const updated = value.slice(0,first)+replacement+value.slice(last)
  if (start === end) {
    const cursor = first+formatted[0].prefix.length+Math.max(0,start-first-formatted[0].old.length)
    return { value: updated, start: cursor, end: cursor }
  }
  return { value: updated, start: first, end: first+replacement.length }
}
