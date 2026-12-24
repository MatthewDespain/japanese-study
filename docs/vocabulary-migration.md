# Existing Vocabulary data — legacy localStorage only

> **Current installations:** after IndexedDB activation, use [current data management](data-management.md). The legacy procedures below apply only to pre-activation localStorage data. Never use them to restore or overwrite retained keys at an activated origin; they do not back up current IndexedDB data.

## Upgrade in place

1. Before switching code, note the old site's address and make a backup using the steps below.
2. Start the refactored app and open **Vocab** using the same browser profile and origin. An origin is the protocol, hostname, and port. For example, `http://localhost:5173` and `http://127.0.0.1:5173` have separate storage. If Vite chooses another port, stop the old server and start the refactored app with the original port, such as `npm run dev -- --port 5173 --strictPort`.
3. Check your word and flashcard counts, custom folders, and a known folder assignment. In the development app, open the browser console and run `runVocabularyDiagnostics()` to compare the raw records with the app's normalized data. Keep the backup until you have confirmed the results after a reload.

The app reads Vocabulary and folder data versions 1–3 from the original keys and normalizes them in memory. A successful save writes the current version to the relevant key. Valid word and folder IDs, membership `wordId` references, and flashcard IDs, schedules, and review history carry forward. The existing migrations normalize eligible version-1 furigana and move folders with legacy `main` or `null` parents under **Custom Content**. Folder expansion uses its current key and falls back to the older key when needed.

| localStorage key | Contents |
| --- | --- |
| `japanese-study-vocab-v1` | Vocabulary records and flashcards, including their schedules and review history |
| `japanese-study-folders-v1` | Custom folders and `{ folderId, wordId }` memberships |
| `japanese-study-folder-expansion-v2` | Current folder expansion preference |
| `japanese-study-folder-expansion-v1` | Legacy expansion preference |

The `-v1` suffix on the Vocabulary and folder keys is part of the key name. The `version` property inside each stored record identifies the data format.

## Back up the original data

1. Open the original site in the browser profile where the entries are visible. Finish any pending edits.
2. In Chrome or Edge, open **Developer Tools → Console** on that tab and run the following snippet. It copies the four original values to the clipboard without writing to localStorage.

   ```js
   {
     const keys = [
       'japanese-study-vocab-v1',
       'japanese-study-folders-v1',
       'japanese-study-folder-expansion-v2',
       'japanese-study-folder-expansion-v1',
     ]
     const values = Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]))
     copy(JSON.stringify({ origin: location.origin, values }, null, 2))
   }
   ```

3. Paste the clipboard into a private text file outside the repository, such as `vocabulary-backup.json`. Check that `origin` matches the old site and that `japanese-study-vocab-v1` contains a string if you expect saved words. A `null` value means that key was absent.

## Move to a different browser profile or origin

Use these steps when changing computers, profiles, hostnames, or ports. Choose a destination with empty Vocabulary storage. The restore stops if any of the four Vocabulary keys already exists there. If both locations contain entries, keep a backup of each and use a separate empty destination for the restore.

1. Open the app at its new URL and confirm the destination in the address bar. Leave **Vocab** closed until the restore finishes to avoid saving from a page with stale state.
2. In the destination tab's developer console, replace `null` on the `const backup` line below with the entire JSON object from the backup file. Run the snippet once. It writes only the saved Vocabulary keys and skips keys that were absent.

   ```js
   {
     const backup = null // Replace null with the entire backup JSON object.
     const keys = [
       'japanese-study-vocab-v1',
       'japanese-study-folders-v1',
       'japanese-study-folder-expansion-v2',
       'japanese-study-folder-expansion-v1',
     ]
     if (!backup?.values || !keys.every(key => Object.hasOwn(backup.values, key) &&
       (backup.values[key] === null || typeof backup.values[key] === 'string'))) {
       throw new Error('Use the JSON object produced by the backup step.')
     }
     if (keys.some(key => localStorage.getItem(key) !== null)) {
       throw new Error('Vocabulary storage already exists at this destination.')
     }
     const entries = keys.map(key => [key, backup.values[key]]).filter(([, value]) => value !== null)
     if (!entries.length) throw new Error('The backup has no saved Vocabulary data.')
     const written = []
     try {
       for (const [key, value] of entries) {
         localStorage.setItem(key, value)
         written.push(key)
       }
     } catch (error) {
       for (const key of written) localStorage.removeItem(key)
       throw error
     }
     console.log(`Restored ${written.length} Vocabulary storage keys at ${location.origin}.`)
   }
   ```

3. Reload the destination tab, open **Vocab**, and repeat the verification from [Upgrade in place](#upgrade-in-place).

## Check unexpected results

- If the library looks empty, confirm the browser profile, the exact origin, and the selected folder and filters. If the original site still shows your entries, make the backup from that session.
- `runVocabularyDiagnostics()` is available on the Vite development server. `STORAGE INTEGRITY VERIFIED (structural checks)` means both raw and normalized data passed the structural checks. An empty dataset can pass, so verify the displayed counts and check a known folder as well.
- A raw legacy folder can report a `main` parent while the normalized view correctly places it under **Custom Content**. If the normalized report has errors, or counts differ unexpectedly, keep the original backup and record the reported check names before editing the data. The diagnostic itself only reads storage.
- The library's CSV and Excel import creates entries and flashcards from source rows. Use the localStorage backup and restore workflow to carry forward existing IDs, assignments, and review progress.
