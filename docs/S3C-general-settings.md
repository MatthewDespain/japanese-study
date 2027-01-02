# S.3C.1 — General Settings simplification (supersedes S.3C)

The General panel remains available for future application-wide settings.
The user rejected separate library defaults and remembered-preference controls.
Libraries themselves are responsible for their current sort, filters, density,
pagination and navigation. Every preference continues to be remembered.

- Restore the shared preference runtime's unconditional retention and remove
  S.3C's temporary memory, policy masking and persisted-field pruning.
- All three libraries read existing remembered values first; if absent, use
  built-in date-added descending, 60px and 50 entries per page. Retired
  user-configured defaults and opt-outs are ignored in live preference resolution.
- Keep v1 user settings fields and their validators intact for V3 backup
  compatibility. No schema migration, data deletion or new storage is needed.
  Existing stored views are not changed by this checkpoint; information already
  pruned by a previous version cannot be reconstructed.
- Remove the General form, editor hook, persistence edit service and memory
  projection helper. Keep Profile and future settings sections untouched.
- Reopen the website after installing; any other open tab running the older
  version should be closed/reloaded.

Manual: verify General contains no form controls, adjust sorting, search,
filters, text size, page size, scroll, tab, and folder selections in all modules;
navigate and reload to confirm changes persist. Run normal regression checks,
storage:preferences:test, storage:settings:test and storage:settings-backup:test.
The retired-S3C native preference rehearsal expects 46 passed, 0 failed.
