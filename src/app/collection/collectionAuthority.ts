export const COLLECTION_AUTHORITY_LOCK='japanese-study-vocabulary-authority'

/** Same authority marker and retained bytes as Vocabulary. No localStorage writes. */
export async function captureActiveCollectionAuthority(storage:Pick<Storage,'getItem'>) {
  const {readAuthority,verifyRetainedVocabulary}=await import('../../features/vocabulary/storage/live/vocabularyAuthority')
  const marker=readAuthority(storage)
  if(marker?.state!=='active')throw new Error('Activate Vocabulary and shared folders on this origin first.')
  const retained=await verifyRetainedVocabulary(storage,marker)
  const expected=JSON.stringify(marker)
  const assert=()=>{
    if(JSON.stringify(readAuthority(storage))!==expected)throw new Error('Storage authority changed. Reload required.')
    for(const value of retained.values)if(storage.getItem(value.key)!==value.raw)
      throw new Error('Retained legacy data changed. Recovery is required.')
  }
  assert()
  return assert
}
