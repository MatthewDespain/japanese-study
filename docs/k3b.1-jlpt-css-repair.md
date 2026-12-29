# K.3B.1 — JLPT stylesheet dependency repair

Reported: Vite/PostCSS ENOENT for jlptBadges.css while transforming
src/app/styles.css. The K.3A patch introduced the stylesheet, whereas the
incremental K.3B patch did not ship it again. An incomplete local dependency
can cause the resolver to report a fallback path outside src.

The existing JLPT rules are now in src/shared/library/styles/library.css
(already loaded for all modules). The old standalone import was removed
from src/app/styles.css. If jlptBadges.css remains on an older installation,
it is unused and may be left alone. No appearance, storage, reference data,
or study behavior changes are intended.

The architecture check now validates quoted and url() local relative CSS
imports against actual case-sensitive file paths, skipping package imports.
Tests include a missing stylesheet and case mismatch. Verified the Vite dev
CSS transform with jlptBadges.css genuinely absent, and confirmed N5/N1
rules are present in transformed CSS.
