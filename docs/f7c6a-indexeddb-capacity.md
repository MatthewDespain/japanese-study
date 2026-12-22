# F.7C.6A — Capacity and Encoding Evaluation

## Scope and reproduction

Benchmark-only changes on the accepted F.7C.5F baseline. No production code/schema/codec/scheduler changes, database migration or user data reads/writes. No new dependencies. Run:

```powershell
npm run storage:capacity -- --out benchmark-results/F7C6A-Local
npm run storage:capacity:browser
```

The first command writes new JSON and CSV files (existing names cannot be overwritten). It uses original F.7C.4A seed 42: 36 exact configurations, six word counts (100, 500, 1000, 2500, 5000, 10000) × six review counts (0, 5, 10, 25, 50, 100 per card), plus four uniform 0–5 controls. Two cards per word. Streaming card visits keep the largest 2-million-event scenario from retaining all history objects; no writes to browser storage. All 40 datasets processed (7,338,478 events across separate datasets); all 40 legacy base UTF-8 and UTF-16 totals exactly matched the F.7C.4A baseline file. Daily usage model is the same as F.7C.4A, using local timezone; compare like timezone for daily fields. Runtime Node v24.24.0, Linux, America/New_York. Reports delivered as F7C6A-Capacity-Core.json, .csv.

## What is measured

- Legacy compact JSON values, including or excluding modeled daily limits and daily usage; same F.7C.4A representation. 
- Sum of production encodeRecord JSON envelope lengths per store, using the same scope strings as live Vocabulary, plus the actual projected order/membership metadata. This is a representation-size comparison, not structured clone/LevelDB/disk size or quota accounting.
- Equivalent verbose scoped review envelopes (same fields with full property names, card ID and sequence). Compare with actual v1 compact encoding; legacy embedded history does not repeat card ID/scope on every event, so codec-only reduction differs from whole dataset reduction.
- Primary and secondary index key JSON array proxies, using actual key paths. These explain index cardinality and repeated key material; they are not additional measured physical bytes. Do not add them to the envelope total as a disk size.
- One revision row, one initial migration receipt; alternate growth model adds one UUID-based receipt for every historical review event, each with actual fixed-length digest/revision fields. This is a scenario, not prediction of existing receipt counts: historical migration imports many events in a single commit, while subsequent reviews, undo, imports and other actions have varying numbers of receipts. Receipts are not in portable backups; the original frozen localStorage values are retained separately, not included in active database totals. Actual legacy retention depends on when cutover occurred.

## Core findings (UTF-8 JSON MiB, 1 MiB=1,048,576 bytes)

| Words | Reviews/card | Legacy incl. modeled daily metadata | IndexedDB envelope + one migration receipt | IndexedDB envelope + one receipt per review (scenario) |
|---:|---:|---:|---:|---:|
|100|0|0.13|0.15|0.15|
|100|5|0.36|0.35|0.54|
|100|100|4.81|4.18|8.07|
|1000|0|1.22|1.42|1.42|
|1000|5|3.57|3.43|5.38|
|1000|25|12.94|11.49|21.22|
|1000|100|48.00|41.60|80.51|
|10000|0|12.20|14.27|14.27|
|10000|5|35.78|34.57|54.03|
|10000|25|129.64|115.45|212.72|
|10000|100|481.49|418.93|808.03|

At the largest configuration: 2,000,000 review events, 2,038,768 domain records, 4,054,032 secondary index entries. Equivalent review envelopes are 656.27 -> 404.08 MiB (38.43% smaller). Whole staged representation is 13.0% smaller than legacy with daily metadata. Empty-history overhead is ~17% at 10,000 words because of per-record envelope and order metadata. Index key JSON proxies alone are 143.98 MiB primary and 391.42 MiB secondary (not additive physical sizes). An ordinary receipt is 204 UTF-8 JSON bytes (initial receipt 249, revision 85). In the one-receipt-per-review model, 2 million additional receipts add 389.10 MiB; total staged + receipts 808.03 MiB, ~67.8% greater than legacy. This is a material long-term maintenance consideration, not evidence of immediate space exhaustion. IndexedDB benefits include scoped record writes and indexed access even where serialized footprint is not smaller.

## Browser measurement

Use the dedicated origin http://127.0.0.1:5180/scripts/indexeddb-capacity.html (strict port; page refuses other origins). Close other test tabs. Click Run isolated capacity evaluation. Executes 100/0, 100/5, 500/5, 1000/5 exact cases sequentially. At most 10,000 history records in any native case. Uses randomly named benchmark-specific database, production adapter, real stage transaction/receipt and full revision-pinned record verification. Reads only its own revision and receipt stores for counts/JSON bytes. Smallest dataset performs 100 actual settings replacements (alternating daily limits, ending with original settings), verifies 101 receipts and exactly one revision, expects 20,400 additional JSON receipt bytes, and checks domain data equals initial plan. Captures origin estimates before schema, after schema, after stage, after receipt experiment, after cleanup. Estimates may be missing/noisy/zero/negative/delayed/padded; not exact per-database or disk usage. Headroom gate (if available) requires at least 64 MiB before each case; no persistent storage request, no quota-fill test, no large native test. The page prevents concurrent runs via Web Locks. Finally closes/deletes only its own allocated test DB; interruption/crash may leave a disposable database. Do not clear site data; if interrupted use a fresh test session, report cleanup errors and test DB name. No production DB or localStorage accessed.

Expected: ALL CAPACITY DATASETS VERIFIED — 4/4; temporary databases deleted. Download JSON (including partial results when known) and send it for comparison/acceptance. Native browser executable not available in the development container; real estimates and native assertions require owner's local run. All native dataset parameters are bounded, with no claim that the largest Node-modeled case can be stored or fit memory in a browser.

## Acceptance and recommendation

57/57 suites, 1723/1723 assertions (31 new); lint/build, strict TypeScript graph, architecture 137 shared files, benchmark runner 6/6. Core 40-case run passed. Browser evaluation pending. Note: no latency measurements in this phase.

Retain current compact codec and schema. Do not truncate review history or prematurely delete receipts: receipt replay semantics protect migration and recovery. Track receipt-retention protocol as a future priority, especially before hosting. Consider compact stable ID/key representation only when measurements justify a versioned migration. Proceed to F.7C.6B after browser report verification, measuring timing with repeatable isolated native transactions.
