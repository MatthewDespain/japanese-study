export const canonicalMeaning = (text: string) => text.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ')

/** Explicit English alternatives only, not semantic inference. Keep punctuation
 * inside qualifiers, brackets and formation-like parenthetical text intact. */
export function meaningChoiceKeys(text: string): string[] {
  const plain = text.normalize('NFKC')
  const alternatives: string[] = []
  const stack: string[] = []
  let start = 0
  for (let i = 0; i < plain.length; i++) {
    const ch = plain[i]
    if (ch === '(' || ch === '[' || ch === '{') stack.push(ch)
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (stack.at(-1) === ({ ')': '(', ']': '[', '}': '{' } as Record<string, string>)[ch]) stack.pop()
    } else if (!stack.length && /[,;/\r\n]/.test(ch)) {
      alternatives.push(plain.slice(start, i))
      start = i + 1
    }
  }
  alternatives.push(plain.slice(start))
  return [...new Set([plain, ...alternatives].map(canonicalMeaning).filter(Boolean))]
}

