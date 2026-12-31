import { getInlineFuriganaPlainText, getInlineFuriganaReading } from '../../../../shared/japanese/inlineFurigana'
import { meaningChoiceKeys } from '../../../../shared/study/engine/meaningChoiceKeys'
import { normalizeGrammarRecallAnswer } from '../../domain/grammarIdentity'

export const canonicalGrammarMeaning = (text: string) => text.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ')
export const foldGrammarKana = (text: string) => text.replace(/[ァ-ヶ]/g, char => String.fromCharCode(char.charCodeAt(0) - 0x60))

export function grammarMeaningKeys(text: string): string[] {
  return meaningChoiceKeys(getInlineFuriganaPlainText(text))
}

/** Canonical name plus any explicitly supplied reading; never guess missing readings. */
export function grammarJapaneseChoiceKeys(text: string): string[] {
  return [...new Set([
    normalizeGrammarRecallAnswer(text),
    canonicalGrammarMeaning(getInlineFuriganaReading(text)).replace(/[\s~〜]/gu, ''),
  ].map(foldGrammarKana).filter(Boolean))]
}

