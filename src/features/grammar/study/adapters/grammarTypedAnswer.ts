import type { TypedAnswerMatcher } from '../../../../shared/study/engine/typedAnswer'
import { normalizeGrammarRecallAnswer } from '../../domain/grammarIdentity'
import type { GrammarEntry } from '../../types/grammar'
import { foldGrammarKana, grammarJapaneseChoiceKeys } from './grammarStudyAnswerKeys'

/** Typed Answer is Japanese-only. Derive answers from the name and explicit
 * annotations; ignore legacy alternate recall fields and English meanings. */
export function grammarAcceptedAnswers(entry: Pick<GrammarEntry, 'grammar'>): string[] {
  return grammarJapaneseChoiceKeys(entry.grammar)
}

/** Compare the entire submitted text to one accepted key. Never infer kanji
 * readings, excuse an incorrect spelling, or accept substrings. */
export const matchesGrammarJapaneseTypedAnswer: TypedAnswerMatcher = (value, accepted) => {
  const key = foldGrammarKana(normalizeGrammarRecallAnswer(value))
  return key.length > 0 && accepted.includes(key)
}
