# K.2C.2 — Reference asset packing

The reference converter and verifier successfully installed the user's KANJIDIC2
and KanjiVG datasets (13,108 metadata records and 6,431 diagrams). The original
one-file-per-diagram layout increases Vite public-directory filesystem work,
especially on Windows in a OneDrive-synchronized project. Cold dependency
optimization may also contribute. This is a performance hypothesis, not a
measured Windows diagnosis.

## Storage layout
- Keep metadata, diagram identity, stroke paths, component annotations, data
  version hashes, and warnings unchanged.
- Store diagrams in deterministic 128-record JSON packs, sorted by code point.
  6,431 diagrams require 51 files rather than 6,431.
- Manifest identifies packed-v1 storage. Legacy manifests remain readable.
- Load diagrams only when requested, using an indexed lookup, single-flight
  pack reads, and a bounded four-pack cache alongside the diagram cache.
- Future source conversions produce packed assets directly.

## Upgrade existing installed assets
Stop Vite, extract the K2C.2 patch into the project root, then run PowerShell
from the project root:

```powershell
python scripts/pack_kanji_reference.py --archive-dir "$env:LOCALAPPDATA\JapaneseStudyWebsite\kanji-reference-legacy"
node scripts/verify-kanji-reference.mjs
python scripts/test_kanji_reference.py
```

Packing compares all decoded records against the originals before publishing
the updated manifest. The original current-version diagram directory is moved
to the specified archive outside the project. The packer refuses to overwrite
a pre-existing archive. Do not delete the archive until verification is
complete. No user-authored entries, folder memberships, IndexedDB data, or
review history are changed. No source download is required.

For the reported dataset expect packed-v1, 51 diagram asset files, 13,108
metadata records, 6,431 diagrams, 6,417 overlapping characters, one radical
annotation warning, and 108 stroke-count disagreements. These source
disagreements are preserved, not suppressed.

## Acceptance
- Automated checks: 94/94 regression suites, 3,346/3,346 assertions; Python
  converter tests (15); lint, build, architecture, benchmark and bundle checks.
- Synthetic full-size migration: 6,431 records packed into 51 files; verifier
  passed, and original files archived.
- Windows performance still requires measurement: run the build twice (the
  first can remove the old output files), restart Vite, allow any cold
  optimizer work to finish, then compare warm page/tab switching and build
  times. No Vite warning limits or optimization settings were changed.
