# S.3A — Settings Page Layout & Navigation

S.2 (including the S.2E.1 backup compatibility fix) was accepted by the user.
This checkpoint introduces the presentation/navigation shell, not settings
editors, authentication or scheduler changes.

## UI layout

The Settings route keeps the shared PageHeader, green site palette, existing
application sidebar and card styles. A compact, sticky left settings menu
contains eight sections. At narrow viewport widths the menu switches to a
wrapping grid above the selected panel. Only one content panel is mounted at a
time. Links have normal keyboard focus and an aria-current page indication;
panel headings label their sections. No fake disabled input controls are
introduced for unimplemented features.

- Profile & account — read-only summary of the persisted local profile
- General preferences — library defaults and remembered preferences
- Appearance & accessibility — display and animation preferences
- Study preferences — practice defaults and Kanji reference
- Study goals — daily distinct reviewed-card target and weekly days
- Spaced repetition — daily limits, day boundaries and scheduling presets
- Data management — existing development Collection Backup & Recovery utility
- Data Sources & Licenses — existing shared source/license component

The backup tool continues to be development-only; production has no link to
an unavailable file. Attribution remains reachable independently of profile
storage loading/error state. Other planned editors display short scope previews.
The account is still local; no sign-in or account switching is made available.

## Architecture

- `src/features/settings/settingsSections.ts` — canonical registry of IDs,
  labels, icons and descriptions; default and query helpers.
- `src/features/settings/Settings.tsx` — route composition and single existing
  usePersistedSettings hook. Section selection uses React Router's query string
  (`/settings?section=appearance`, etc.), not an additional persistence key.
  Missing or unrecognized sections fall back to Profile & account; clicking a
  link creates browser history, and deep links/reloads select the same section.
  No router infrastructure or sidebar links have been changed.
- `components/SettingsNavigation.tsx` — accessible link navigation.
- `components/SettingsSectionPanel.tsx` — reusable section heading/body shell.
- `components/SettingsSectionContent.tsx` — current views/preview rows,
  including actual profile data, load/error/retry status, recovery and licenses.
  Later sections can be extracted into their own editor components.
- `styles/settingsPage.css` — feature-scoped layout; variables
  `--settings-navigation-width`, `--settings-layout-gap`,
  `--settings-panel-padding`, `--settings-control-height`.
  Main responsive change occurs at 820px viewport width. The site-wide
  layout/colors, study module CSS and data repositories remain untouched.

Navigation never writes a preference document. The existing settings hook
initializes only absent profile/account documents as in S.2; no new store,
migration, preference keys or study settings activation is introduced.

## Verification

Run npm test, npm run lint, npm run build, npm run check:architecture,
npm run benchmark:test, npm run bundle:audit.
119/119 regression suites, 4,476/4,476 assertions, including 26 new navigation
and content tests and the existing 5 attribution checks updated to visit the
dedicated attribution section. The regression verifies deep-link selection,
fallback, unique current link, accessible headings, local profile display,
load/retry state, card-based goal copy, development-only backup link and
license rendering. These are Node-rendered component tests, not live browser
viewport or interaction checks.

Manual: open Settings, select all eight sections, reload a direct section URL,
use browser Back/Forward, navigate with Tab/Enter, check a narrow viewport and
verify the current section remains clear. Check the existing backup utility
under Data management and credits under Data Sources & Licenses. Confirm the
other study modules and saved preferences remain unchanged.
