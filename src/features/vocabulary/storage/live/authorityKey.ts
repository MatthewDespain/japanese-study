export const VOCABULARY_AUTHORITY_KEY = 'japanese-study-vocabulary-authority-v1'

/** Patched legacy writers must stop once migration begins. Older loaded
 * bundles cannot honor this fence; activation requires closing those tabs. */
export function assertLegacyVocabularyWritable(storage: Pick<Storage, 'getItem'> = localStorage) {
  if (storage.getItem(VOCABULARY_AUTHORITY_KEY) !== null) throw new Error('Legacy vocabulary storage is fenced by IndexedDB migration.')
}
