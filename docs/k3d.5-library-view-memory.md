# K.3D.5 — Library view memory and discard Escape refinements

**Superseded in part by K.3D.6.** See `k3d.6-ui-followup.md` for the new Escape action, header alignment and persistent entries-per-page policy.

## Appearance

- Kanji widths: 10%, 22%, 14%, 14%, 8%, 27%, 5% (user specified).
- The Kanji Clear Filters control is aligned to the same 16px trailing
  table inset as Vocabulary and Grammar (10px cell padding + 6px action margin).
- Vocabulary POS labels use a 9px checkbox-to-badge gap (formerly 5px) in
  the three-column layout. The narrow layout also adds 4px to the gap.
- Inline POS/JLPT checkbox pointer focus no longer inherits the text-input
  box shadow. Keyboard focus indicators remain for accessibility.

## Escape delay for discard warnings

All Add/Edit discard dialogs and Vocabulary/Grammar/Kanji Import warnings
use the same setting in `src/shared/components/discardEscape.ts`:

```ts
export const DISCARD_ESCAPE_DELAY_MS = 500
```

Measured from opening the warning (immediately after the attempted close).
A fresh Escape after this delay dismisses the warning and keeps the underlying
draft open. Holding Escape does not dismiss it because repeat events are
ignored. Clicking Keep editing or Discard still works immediately. Other
dialogs retain their original Escape behavior.

## Library view memory

All three libraries remember row height, scroll position, page number, and
entries per page independently. Row-height preferences use localStorage and
scroll/pagination preferences use sessionStorage, with in-memory fallback.
Restore occurs when the library is hydrated and its layout is mounted.
Position is clamped to the document's available scroll range if the content
has shrunk. Pagination is clamped if there are fewer matching records.
Existing explicit filter/sort changes still reset pagination to page 1.
Scroll persistence is debounced and flushed upon leaving the library;
no study or reference data are written.

Implementation: `src/shared/library/useLibraryViewport.ts`,
`libraryViewportPreferences.ts`, `useLibraryPagination.ts`, and
`components/LibraryLayout.tsx`.

## Manual verification

- Apply a filter in every library; compare the trailing edge of Clear Filters.
- Toggle POS and JLPT with mouse; no square focus shadow should remain.
  Keyboard Tab should retain a visible focus indicator.
- Enter data in each Add and Edit form and import wizard; press Escape once.
  Press it again immediately (warning remains), wait half a second and press
  again (warning closes, draft preserved). Holding Escape must not dismiss.
- Give each library a different slider setting, page and scroll offset.
  Switch between the three routes and between Library/Practice/Review. Return
  to each library and verify it restores its own position and row height.
- Reload the page and check remembered row dimensions and tab-local view.
  Check with fewer matching entries after filtering or deletion.
