# S.3D — Appearance Settings

## Controls
- Light, Dark, and System theme; light remains default. Module orange, blue,
  and purple accents have dark counterparts; shared pages retain green.
- Interface scale: 80–130%, default 100%. CSS zoom applies to the entire
  document body, including dialogs. Existing viewport-pixel pointer and
  menu coordinates are converted to layout pixels where necessary.
- Flashcard text: 75–150%, default 100%. Shared prompt, answer and readings
  typography scales independently; library density is untouched.
- Sidebar preferred width: 160–280px, default 220px. Responsive compact
  navigation continues to take precedence on narrow viewports.
- Folder width: 180–520px, default 280px, automatically saved via the same
  user-scoped device preference store as dragging. Responsive library width
  constraints still take precedence.
- Reduced motion: system, enabled, or disabled; separate flip, navigation,
  and interface animation switches. Reduced motion takes precedence over
  the switches, but manual stroke navigation is preserved.

## Persistence
Profile appearance fields use a revision-guarded user-document commit,
with exact retry and readback, and apply immediately after Save changes.
Cancel discards unsaved values. Restore appearance defaults stages the
original values, then Save applies them. Folder width is independent and
auto-saves; it has its own reset. No new storage keys or schema changes.
The historical v1 device appearance fields except folder width are retained
for backup compatibility, but are not active overrides of profile settings.
Open tabs should reload to receive changes made in another tab.
System preference change listeners update the document while System is selected.

## Verification
Run npm test, npm run lint, npm run build, npm run check:architecture,
npm run benchmark:test, npm run bundle:audit, npm run storage:settings:test
(expected 78), npm run storage:settings-backup:test, npm run storage:preferences:test
(expected 46), and npm run appearance:test (expected 10).
The appearance rehearsal uses a standalone document with CSS fixtures and
does not access the application's study database.

Manually inspect all 6 routes and dialogs in light/dark, toggle system preference,
test 80% and 130% zoom with right-click menus, folder dragging, Ctrl-drag
selection and narrow viewport; verify larger flashcard text wraps in each
format and both directions of Review. Verify keyboard and manual stroke
controls with reduced motion. Confirm all settings survive reload, that
pane resize and the Appearance slider agree, and that previous library
filters and study progress are unchanged.
