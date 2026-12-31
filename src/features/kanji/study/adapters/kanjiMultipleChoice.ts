import { createPreparedEntry } from '../../../../shared/study/engine/preparedEntry'
import { createFourChoiceQuestion } from '../../../../shared/study/engine/multipleChoice'
import type { RankedStudyChoice, StudyChoice } from '../../../../shared/study/engine/multipleChoice'
import { meaningChoiceKeys } from '../../../../shared/study/engine/meaningChoiceKeys'
import type { KanjiEntry } from '../../types/kanji'
import type { KanjiRecallDirection } from '../../storage/kanjiRecords'

type ChoiceEntry = Pick<KanjiEntry, 'id' | 'character' | 'meaning'>

/** A stable, order-independent identity for quiz content. Folder changes,
 * scheduling changes, and optional details do not invalidate quiz history. */
export function kanjiQuestionContentKey(entries: readonly ChoiceEntry[]): string {
  return JSON.stringify(entries.map(entry => [entry.id, entry.character, entry.meaning]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
}

export function createKanjiQuestionBuilder() {
  const prepare = createPreparedEntry(
    (entry: ChoiceEntry) => [entry.character, entry.meaning],
    ([character, meaning]) => ({
      japaneseLabel: character,
      englishLabel: meaning,
      japaneseKeys: [character],
      englishKeys: meaningChoiceKeys(meaning),
    }),
  )
  return (
    entry: ChoiceEntry, direction: KanjiRecallDirection, entries: readonly ChoiceEntry[],
    selectedEntryIds: ReadonlySet<string>, random: () => number = Math.random,
  ) => {
    const english = direction === 'english-recall'
    const current = prepare(entry)
    const promptKeys = new Set(english ? current.japaneseKeys : current.englishKeys)
    const choice = (id: string, info: ReturnType<typeof prepare>): StudyChoice => ({
      id, label: english ? info.englishLabel : info.japaneseLabel,
      keys: english ? info.englishKeys : info.japaneseKeys,
    })
    const correct = choice(entry.id, current)
    if (!promptKeys.size) return null
    const candidates: RankedStudyChoice[] = []
    for (const candidate of entries) {
      if (candidate.id === entry.id) continue
      const info = prepare(candidate)
      if ((english ? info.japaneseKeys : info.englishKeys).some(key => promptKeys.has(key))) continue
      candidates.push({ ...choice(candidate.id, info), priority: selectedEntryIds.has(candidate.id) ? 0 : 1 })
    }
    const question = createFourChoiceQuestion(correct, candidates, random)
    // Keep internal prepared keys private to the cache.
    return question && { ...question, choices: question.choices.map(item => ({ ...item, keys: [...item.keys] })) }
  }
}

export const buildKanjiQuestion = createKanjiQuestionBuilder()
