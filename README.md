# Japanese Study

A Japanese study website for USF Modern Japanese coursework and personal study, built with React, TypeScript and Vite. Vocabulary is the reference implementation for the future Grammar and Kanji libraries, study sessions and persistence.

## Current functionality

- **Library:** nested academic/custom folders, multiple memberships, entry editing, Japanese/romaji search, sorting, pagination, bulk assignment/deletion, CSV/TSV/text/Excel imports, and study progress.
- **Practice:** unrestricted flashcards, multiple choice and Japanese typed answers, folder selection, session-only scoring and retry rounds. Practice does not write review history or change schedules; explicit editing/flagging remains persistent.
- **Review:** automatically shuffled due flashcards, both recall directions, Again/Hard/Good/Easy, interval previews, undo, daily eligibility and progress. Scheduling is a configurable SM-2 variant behind a shared scheduler interface.
- Vocabulary data uses IndexedDB after verified activation. Legacy localStorage records are retained as migration evidence, not live data. UI preferences remain browser-local. Grammar and Kanji routes are placeholders in the inspected checkpoint.

## Local development

Use Node.js 24 or later and npm (the audited workspace used Node 24). Install the locked dependencies:

```powershell
npm ci
npm run dev
```

Open the URL printed by Vite and select **Vocab**. Keep the same browser profile, protocol, hostname and port for existing data. For example, `localhost` and `127.0.0.1` are different origins. This app is local-first, not an account-backed or synchronized service.

## Data safety

Read [current data management](docs/data-management.md) before activation, changing origins, backing up or restoring. Use the development backup utility at `/scripts/vocabulary-backup.html` on the **same origin** as your data. After activation, a legacy localStorage export does not contain current review or library changes. Keep independent backups outside Git. Do not clear storage or downgrade to an old writer as a recovery strategy.

## Verification

```powershell
npm test
npm run lint
npm run build
npm run check:architecture
npm run benchmark:test
```

The build type-checks the app and emits `dist/`. Use `npm run preview` for production-build inspection (different origin unless configured). In the development app, run `await runVocabularyDiagnostics()` in the console. On the active origin verify backend `indexeddb`, healthy status, expected word/card/folder counts, and a known reviewed card. Structural success alone does not establish that the correct dataset is present.

Native IndexedDB verification uses isolated browser test pages: `npm run storage:indexeddb:test`, `npm run storage:migration:test`, `npm run storage:library:test`, `npm run storage:review:test`, `npm run storage:recovery:test`. Run individually, inspect results and cleanup, then stop each server. See [performance acceptance](docs/f7c7d-performance-acceptance.md) for benchmark scope and limitations.

## Project structure and guides

| Path | Responsibility |
| --- | --- |
| `src/app`, `src/layouts` | Routes, shell, navigation, global styles |
| `src/features/vocabulary` | Domain model, library, importer, study adapters, persistence commands and diagnostics |
| `src/shared` | Reusable folder, library, import, study, scheduler, Japanese text, UI and storage infrastructure |
| `src/features/grammar`, `src/features/kanji` | Future features |
| `scripts` | Automated regressions, isolated browser tests, development backup/recovery tools and benchmarks |

- [Current architecture and history](docs/architecture.md)
- [Feature development and reuse guide](docs/feature-development.md)
- [Current data management](docs/data-management.md)
- [Vocabulary audit closeout](docs/f7e-vocabulary-acceptance.md)
