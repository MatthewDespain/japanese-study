# S.3B — Profile & Account Settings

## Navigation refinement

The settings registry now contains exactly seven labels/headings in order:
Profile, General, Appearance, Study Preferences, Spaced Repetition,
Data Management, Data Sources & Licenses. Study Goals is a subsection of
Study Preferences. Existing `?section=goals` bookmarks resolve to Study
Preferences; all other section IDs and deep links remain unchanged.

## Profile editing

The local profile panel now allows editing optional display name and
named time zone with explicit Save changes and Cancel actions. The display
name is trimmed and limited to 100 characters; an empty name is stored
as null. An IANA time-zone datalist assists entry, and strict validation
accepts recognized zone names/aliases (including UTC) while refusing
invalid zones and fixed offsets rather than silently saving a default.
Only a confirmed save updates the profile summary. Cancel discards the
draft. The draft is retained while navigating between Settings sections;
leaving the Settings page without saving discards it.

The app still uses a local profile and no credentials, account creation,
authentication, avatar upload or remote backend. The selected time zone is
persisted, but it does not alter daily review boundaries or existing review
timestamps until the planned study-day integration. Proficiency and target
JLPT are excluded from the interface. Existing v1 profile fields, including
these retired fields and avatar reference, remain untouched for backward
compatibility and exact V3 restoration. No database or backup schema upgrade.

## Implementation

- `shared/profile/repository/profileEdits.ts` validates drafts and composes
  write requests from the existing owner-scoped profile document. Preserves
  creation time, identity and all unedited fields, advances updatedAt
  monotonically, guards expected revision, and avoids no-op writes.
- `shared/settings/repository/usePersistedSettings.ts` opens the existing
  scoped repository only for explicit saves, protects the write/readback
  with a shared recovery lease, closes the connection and updates only the
  profile snapshot after confirmation.
- `features/settings/profile/useProfileEditor.ts` owns the route-scoped
  draft, save-in-flight guard, feedback and reload-on-conflict handling.
- `features/settings/profile/ProfileEditor.tsx` renders accessible form
  controls and validation, using the existing site green palette.
- `settingsSections.ts` and `SettingsSectionContent.tsx` implement the
  renamed navigation and Study Goals grouping.

Stale revisions never overwrite a newer profile. An unknown commit outcome
may be retried only with the identical operation ID and document. After
commit the service verifies the stored revision and exact document. Failed
readback or competing writes require explicit reload; other known failures
leave the draft available for retry. Profile changes do not write the user,
device, session or study repository records.

## Acceptance

Run npm test, npm run lint, npm run build, npm run check:architecture,
npm run benchmark:test, npm run bundle:audit. Expected 120 suites,
4,500 assertions, including 24 new profile editor service assertions.
The native settings repository check now runs the same 24 assertions using
disposable IndexedDB and expects 72 passed checks. The existing
settings-backup test stays at 39.

Manual: verify seven labels and headings, Study Goals under Study Preferences,
legacy goals bookmark, optional display name, named time-zone typeahead,
validation, Save/Cancel, reloading and leaving/returning to Profile.
Check a complete backup contains the saved profile; rehearse in isolation.
Verify all three study modules and their review progress remain unchanged.
Native browser interactions have not been exercised in the development
environment; verify locally.
