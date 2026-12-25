import { openIndexedDbRepository } from '../../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { DATABASE_NAME, DATABASE_VERSION, SHARED_FOLDER_DATABASE_VERSION } from '../../../../../shared/storage/repository/indexeddb/schema'
import { canonicalJson } from '../../../../../shared/storage/repository/indexeddb/requestDigest'
import { readSharedFolderAuthority } from '../../live/sharedVocabularyRepository'
import { readAuthority, verifyRetainedVocabulary } from '../../live/vocabularyAuthority'
import type { VocabularyRepositoryRecords } from '../vocabularyMigration'
import { captureSharedFolderBackup, rehearseSharedFolderMigrationInRepository, verifySharedFolderBackup } from './sharedFolderMigration'

/** Explicit export from the active origin, never a localStorage fallback.
 * Check for the existing database before opening; refuse version changes. */
export async function exportActiveSharedFolderBackup() {
  const marker = readAuthority(localStorage)
  if (marker?.state !== 'active') throw new Error('An active IndexedDB Vocabulary library is required. Open this page on the same origin as your study website.')
  await verifyRetainedVocabulary(localStorage,marker)
  if (typeof indexedDB.databases !== 'function') throw new Error('This browser cannot verify the existing database. Use a supported Chromium browser.')
  const info = (await indexedDB.databases()).find(db=>db.name===DATABASE_NAME)
  if (info?.version !== DATABASE_VERSION && info?.version !== SHARED_FOLDER_DATABASE_VERSION) throw new Error('Active database missing or version differs. No migration attempted.')
  const repo = await openIndexedDbRepository<VocabularyRepositoryRecords>({existingOnly:true})
  try {
    if (await readSharedFolderAuthority(repo)) throw new Error('Shared folders are already active. Use Export current Vocabulary for a current portable backup.')
    const backup = await captureSharedFolderBackup(repo)
    if (canonicalJson(readAuthority(localStorage)) !== canonicalJson(marker)) throw new Error('Vocabulary authority changed during export.')
    await verifyRetainedVocabulary(localStorage,marker)
    return backup
  } finally {repo.close()}
}

const TEMP_PREFIX = 'japanese-study-g2b3-rehearsal-'
function cleanup(name: string): Promise<void> {
  if (!name.startsWith(TEMP_PREFIX)) return Promise.reject(new Error('Not a rehearsal database.'))
  return new Promise((resolve,reject)=>{
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess=()=>resolve()
    request.onerror=()=>reject(request.error ?? new Error('Rehearsal cleanup failed.'))
    request.onblocked=()=>reject(new Error('Rehearsal cleanup blocked: '+name))
  })
}

/** Import only the selected backup file into a random temporary database.
 * No access to live records or localStorage during the rehearsal. */
export async function rehearseSharedFolderMigration(input: unknown) {
  const backup = await verifySharedFolderBackup(input)
  const id = crypto.randomUUID()
  const name = TEMP_PREFIX+id
  try {
    const repo = await openIndexedDbRepository<VocabularyRepositoryRecords>({name})
    try { return await rehearseSharedFolderMigrationInRepository(repo,backup,'g2b3-rehearsal:'+id) }
    finally {repo.close()}
  } finally {await cleanup(name)}
}
