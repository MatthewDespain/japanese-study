# S.2A — Settings Domain Types & Validation

Baseline: PreS1C Git snapshot db21c840a0fb296bc699de310ec5a2d30cde92c6.

## Scope

Add pure, versioned domain contracts for profile identity, user preferences,
device overrides and temporary view state. No UI, repository schema, storage
authority, runtime preference migration, scheduler behavior or module entry
files are changed. No sign-in or authentication is implemented. S.2B will
introduce the active local profile provider, retaining the local-user collection.

## Files and responsibilities

- `shared/profile/domain/profileTypes.ts`: separate user/collection identities,
  mode, profile data and versioned profile document.
- `shared/profile/domain/profileValidation.ts`: deterministic default profile
  creation, profile decoding against an expected user, named time zone
  normalization, timestamp/identity checks. The caller supplies the clock and
  detected time zone (UTC fallback); this does not change review-day calculation.
- `shared/settings/domain/settingsTypes.ts`: account defaults, module-specific
  sort types, display-only device overrides, working session state, schema v1.
- `shared/settings/defaults/settingsDefaults.ts`: fresh defaults and immutable
  approved scheduling preset linked to DEFAULT_SM2_CONFIG.
- `shared/settings/validation/valueValidation.ts` and `settingsValidation.ts`:
  allowlisted normalization and version/owner checking.
- `shared/settings/resolution/resolveSettings.ts`: validated precedence and
  typed-answer Japanese recall restriction; reduced motion resolution.
- `shared/settings/tests/settingsDomainTests.ts`: regression coverage registered
  in the existing consolidated test runner.

## Ownership & validation

The document decoders reject unsupported versions or a mismatched expected
owner. These checks are logical isolation only; the future hosted backend must
enforce authorization. Do not use a client-supplied user or collection ID as
proof of account ownership. Account credentials are not part of a profile.

Missing/invalid fields within a known-version preference document fall back
to defaults. Invalid device/session overrides are omitted so they cannot erase
a valid user setting. Numeric strings are not coerced; the existing library
slider snaps in-range integer values to its 2px step. Strict study limit
validation rejects malformed limits rather than clearing them.

Daily limits remain in the authoritative per-module study repository. They
are not duplicated in account defaults; parseDailyStudyLimits wraps the existing
scheduler validation. No new review history metrics are added. Daily card
goals are positive integers or disabled (null); weekly goals are 1–7 days or
disabled, and require a daily goal.

The account default is distinct from a device override and an active view.
Library memory and Practice remember flags determine which state should be
retained during future hydration, not whether the current user can interact
with their controls. Device/session values cannot modify scheduling/goal
configuration. Filter category normalization, session persistence, and folder
ID membership verification will be integrated in S.2D using existing adapters.

## Defaults and provisional display ranges

- Theme light; interface and flashcard text scale 100%; sidebar 220px (verified
  in existing CSS, not the 200px earlier design illustration); folder pane 280px.
- Interface scale 80–130%; card scale 75–150%; desktop sidebar 160–280px;
  folder width 180–520px. Responsive CSS still controls actual mobile layout.
  Proposed scale/sidebar bounds will be evaluated during Appearance implementation.
- Library text slider 20–80, step 2, default 60; page size 1–1000, default 50;
  descending date added. Existing density calculations are reused.
- Practice defaults: Japanese recall, flashcards, no automatic shuffle, reading
  hidden, details collapsed. Stored recall is preserved in typed mode; effective
  typed recall is Japanese. Explicit false values are honored.
- Kanji playback speed 1x or 2x, numbers/autoplay/components enabled (later
  integration must respect reduced motion for autoplay).
- Reduced motion follows system by default and overrides decorative animation.
- Daily reset is 00:00; actual timezone-aware day boundaries deferred to S.4C.
- Default SM-2 only; preset descriptor has separate scheduler and configuration
  versions. Custom presets and advanced validation/activation are deferred to
  S.4D. No parameters or existing due dates are changed.

Optional font selection, advanced interaction controls, production backup UI,
settings persistence and all live setting consumers remain subsequent checkpoints.
Settings are not user-editable on the site yet.

## Regression

Run npm test, npm run lint, npm run build, npm run check:architecture,
npm run benchmark:test, npm run bundle:audit. The baseline passed 113 suites
and 4210 assertions. This checkpoint adds one suite with 76 assertions.
