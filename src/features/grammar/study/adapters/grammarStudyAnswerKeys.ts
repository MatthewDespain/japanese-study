import { getInlineFuriganaPlainText, getInlineFuriganaReading } from '../../../../shared/japanese/inlineFurigana'
import { normalizeGrammarRecallAnswer } from '../../domain/grammarIdentity'

export const canonicalGrammarMeaning = (text: string) => text.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ')
export const foldGrammarKana = (text: string) => text.replace(/[ァ-ヶ]/g, char => String.fromCharCode(char.charCodeAt(0) - 0x60))

/** Explicit English alternatives only, not semantic inference. Keep punctuation
 * inside qualifiers, brackets and formation-like parenthetical text intact. */
export function grammarMeaningKeys(text: string): string[] {
  const plain = getInlineFuriganaPlainText(text).normalize('NFKC')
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
  return [...new Set([plain, ...alternatives].map(canonicalGrammarMeaning).filter(Boolean))]
}

/** Canonical name plus any explicitly supplied reading; never guess missing readings. */
export function grammarJapaneseChoiceKeys(text: string): string[] {
  return [...new Set([
    normalizeGrammarRecallAnswer(text),
    canonicalGrammarMeaning(getInlineFuriganaReading(text)).replace(/[\s~〜]/gu, ''),
  ].map(foldGrammarKana).filter(Boolean))]
}

