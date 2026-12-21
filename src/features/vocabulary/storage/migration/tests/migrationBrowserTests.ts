import { rehearseVocabularyMigration } from '../stageVocabularyMigration'
import { fixtureBackup, migrationFixture } from './migrationFixture'

/** Real IndexedDB isolated rehearsals; no localStorage reads or writes. */
export async function runMigrationBrowserTests() {
  let passed = 0, failed = 0
  const failures: string[] = []
  function check(label: string, okay: boolean) {
    if (okay) passed++
    else { failed++; failures.push(label) }
  }
  const { vocabulary, folders } = migrationFixture()
  const { backup, values } = await fixtureBackup(vocabulary, folders)
  const before = JSON.stringify([...values])
  const modern = await rehearseVocabularyMigration(backup)
  check('Modern native migration verified all counts', modern.counts.entries === 1 && modern.counts.cards === 2 && modern.counts.reviewHistory === 2 && modern.counts.folders === 2 && modern.counts.folderMemberships === 2 && modern.counts.dailyUsage === 2 && modern.counts.settings === 1)
  check('Modern native migration returns expected source digest', modern.sourceDigest === backup.sha256 && modern.normalizations.length === 0)
  check('Native rehearsal leaves original bytes untouched', JSON.stringify([...values]) === before)
  const old = await fixtureBackup(
    { ...vocabulary, version: 1, words: [{ ...vocabulary.words[0], japanese: '地理', furigana: 'ちり' }] },
    { ...folders, version: 2, folders: [{ ...folders.folders[0], parentId: 'main' }, folders.folders[1]] }
  )
  const legacy = await rehearseVocabularyMigration(old.backup)
  check('Native legacy normalization and parity passed', legacy.normalizations.some(s => s.includes('furigana')) && legacy.normalizations.some(s => s.includes('legacy root')) && legacy.counts.reviewHistory === 2)
  const large = await fixtureBackup({ ...vocabulary, cards: [{ ...vocabulary.cards[0], history: Array.from({ length: 501 }, (_, i) => ({ ...vocabulary.cards[0].history[0], id: 'event-' + i })) }, vocabulary.cards[1]] }, folders)
  check('Native multi-page readback verified 501 events', (await rehearseVocabularyMigration(large.backup)).counts.reviewHistory === 501)
  const empty = await fixtureBackup(null, null)
  const emptyResult = await rehearseVocabularyMigration(empty.backup)
  check('Native empty source keeps no entries/cards and one settings record', emptyResult.counts.entries === 0 && emptyResult.counts.cards === 0 && emptyResult.counts.settings === 1)
  let rejected = false
  try { await rehearseVocabularyMigration({ ...backup, sha256: '0'.repeat(64) }) } catch (error) { rejected = String(error).includes('checksum') }
  check('Tampered backup rejected before creating rehearsal', rejected)
  return { passed, failed, failures }
}
