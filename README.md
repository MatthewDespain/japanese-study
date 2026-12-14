# Japanese Study

A local Japanese study website for USF Modern Japanese coursework and personal study, built with React, TypeScript, and Vite. The Vocabulary Library supports nested folders, manual entry and editing, Japanese and romaji search, sorting, pagination, bulk assignment and deletion, and imports from pasted text, CSV, TSV, TXT, and Excel. Your Vocabulary entries, flashcards, and folder data live in browser localStorage.

Vocabulary is the working implementation of the shared library. Grammar and Kanji have placeholder pages. The Vocabulary Flashcards and Review tabs show study counts and are placeholders for study sessions.

## Local development

Use Node.js 24 or later with npm.

```powershell
npm ci
npm run dev
```

Open the URL printed by Vite and select **Vocab**. If you already have Vocabulary data, keep the same browser profile, hostname, and port. Follow the [Vocabulary data migration guide](docs/vocabulary-migration.md) for an in-place upgrade, a backup, or a move to a different browser or URL.

## Verification

```powershell
npm test
npm run lint
npm run build
```

`npm test` runs the folder, library, import, bulk operation, and storage regression suites. `npm run build` type-checks the app and writes the production build to `dist/`. Run `npm run preview` to inspect that build locally.

In development, run `runVocabularyDiagnostics()` in the browser console for a read-only check of the raw and normalized Vocabulary and folder data.

## Project structure

| Path | Responsibility |
| --- | --- |
| [`src/app`](src/app) and [`src/layouts`](src/layouts) | Routes, shell, navigation, and global stylesheet imports |
| [`src/features`](src/features) | Route pages, entry models, storage adapters, and feature-specific workflows |
| [`src/shared`](src/shared) | Reusable folder, library, and import infrastructure, Japanese text rendering, and base styles |
| [`scripts/run-vocab-tests.mjs`](scripts/run-vocab-tests.mjs) | Regression runner for the shared foundations and Vocabulary |

See the [architecture and reusable components guide](docs/architecture.md) for integration contracts and the Vocabulary reference implementation.
