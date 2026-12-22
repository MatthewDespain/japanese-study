# F.7C — Final performance and scalability acceptance

**Status: ACCEPTED / CLOSED — December 22, 2026.**

The project owner confirmed satisfaction with the optimizations and authorized closing F.7C after reviewing F.7C.7D native results. F.7C.1–F.7C.7D are complete. This checkpoint changes documentation only; it does not change runtime code, database schemas, migrations, scheduler parameters, review retention, or UI behavior.

## Evidence and reproducibility

Sources: owner-supplied `F7C6B-Transactions-Browser.json`, `F7C6C-Reads-Browser.json`, `F7C7D-Transactions-Browser.json`, `F7C7D-Reads-Browser.json`. Store the original reports with the project records if desired. See [benchmark methodology](f7c7d-post-optimization-benchmark.md) and earlier acceptance documents.

Both native runs used Chrome 159 on Windows, America/New_York, seed 42, four standard fixture datasets, 10 measured repetitions and 2 warmups. No extended fixtures. The post-optimization reports contain 48 transaction profiles, 48 read profiles and 4 reopen profiles, totaling 1,000 measured samples, including 440 successful measured transaction commits. All 8 fixture instances passed integrity verification and cleanup; no reported errors. Recalculated all 356 timing summaries from raw samples. All 44 comparable non-deletion transaction mutation metrics and all 44 original read profiles' logical scope and result sizes matched the historical baseline. Prior regression checkpoint: 62/62 suites, 1,909/1,909 assertions, lint, build, architecture guard and benchmark tests passed.

## Native transaction medians (ms)

Each cell is historical baseline → optimized; columns are vocabulary entries / review events per card.

| Operation | 100/0 | 100/5 | 1000/5 | 1000/25 |
|---|---:|---:|---:|---:|
| add-one | 6.05 → 3.55 | 8.35 → 3.70 | 63.60 → 6.05 | 225.65 → 6.60 |
| edit-one | 4.40 → 2.70 | 8.75 → 2.60 | 67.00 → 4.20 | 218.70 → 4.50 |
| import-100 | 74.15 → 74.40 | 75.80 → 74.55 | 401.25 → 77.50 | 322.90 → 95.20 |
| delete-first-10 | 80.15 → 12.60 | 106.40 → 36.20 | 1004.95 → 36.45 | 1468.75 → 178.50 |
| rate-cold-day | 2.80 → 3.35 | 3.15 → 3.40 | 4.80 → 3.70 | 12.65 → 4.30 |
| rate-warm-day | 2.70 → 3.30 | 3.25 → 3.30 | 3.15 → 3.30 | 3.35 → 4.00 |
| rate-prepared-commit | 2.80 → 2.80 | 2.95 → 3.15 | 2.90 → 2.90 | 3.15 → 2.85 |
| undo | 2.70 → 3.30 | 2.80 → 3.70 | 2.85 → 4.10 | 3.55 → 10.40 |
| flag | 2.35 → 2.35 | 2.40 → 2.30 | 2.45 → 2.75 | 3.05 → 2.90 |
| suspend | 2.45 → 2.65 | 2.30 → 2.75 | 2.40 → 2.60 | 3.45 → 2.55 |
| stale-revision | 0.30 → 0.30 | 0.30 → 0.20 | 0.30 → 0.25 | 0.30 → 0.40 |
| competing-writes | 2.65 → 2.95 | 2.40 → 2.80 | 2.65 → 2.45 | 4.10 → 2.25 |

Largest fixture: add 34.2× faster, edit 48.6× faster, import 3.4× faster, delete 8.2× faster relative to historical medians. These are observed wall-time ratios, not complexity guarantees. Stable deletion reduces 4,200 domain mutations to 537 (87.2% reduction), all legitimate deletes: 10 entries, 20 cards, 7 memberships and 500 historical events. Replacement-record envelope bytes fall from 1,507,384 to zero; deletion keys, metadata and indexes still incur I/O. Ordinary add/edit/import/flag/suspend read no history during the timed command. Rating checks for a duplicate event (one lookup, zero rows); Undo reads one event. The largest deletion reads 20 owned histories, totaling 500 rows, rather than all 50,000.

Warm rating median rose 3.35 → 4.00 ms; Undo rose 3.55 → 10.40 ms (+6.85 ms). Their observed P95 decreased 29.80 → 5.20 ms and 26.40 → 19.70 ms respectively. Accept these absolute latency costs in exchange for scoped state, verified integrity, and targeted reads. With 10 samples, nearest-rank P95 is the sample maximum, not a reliable production SLA.

## Native read medians (ms)

Original query profiles retained identical scope and result sizes. In the largest case many unchanged queries were faster in the newer session; do not assign that difference entirely to architecture. Use within-session full versus scoped hydration to isolate the meaningful startup trade-off.

| Operation | Historical 1000/25 | Current 1000/25 |
|---|---:|---:|
| full-hydration | 2476.00 | 729.00 |
| library-scoped | 85.05 | 30.60 |
| entry-key | 0.70 | 0.20 |
| cards-by-entry | 0.30 | 0.30 |
| memberships-by-folder | 1.10 | 0.60 |
| due-index | 57.35 | 19.35 |
| due-scan | 53.35 | 18.05 |
| card-history | 2.45 | 0.80 |
| history-first-page | 4.55 | 1.70 |
| history-time-range | 141.95 | 55.90 |
| history-all | 1230.10 | 368.70 |

## Hydration trade-off

| Words/reviews per card | Historical full ms | Current full ms | Current scoped ms | Full result bytes | Scoped result bytes | History retained (full → scoped) |
|---|---:|---:|---:|---:|---:|---:|
| 100/0 | 8.10 | 7.70 | 7.70 | 269532 | 279247 | 0 → 0 |
| 100/5 | 19.45 | 19.25 | 25.20 | 817619 | 312340 | 1000 → 0 |
| 1000/5 | 181.40 | 179.30 | 237.40 | 8136062 | 3052484 | 10000 → 0 |
| 1000/25 | 2476.00 | 729.00 | 1164.10 | 30098838 | 4381768 | 50000 → 0 |

At 50,000 events, scoped hydration reduces serialized result size 85.4% (30,098,838 → 4,381,768 bytes), not a direct heap or disk measurement. It retains zero historical event payloads but still reads all history in bounded pages for validation and legacy inference: both hydration modes read 112 calls / 53,734 records. Scoped median 1,164.10 ms versus same-session full median 729.00 ms represents a 59.7% latency increase. Relative to the historical 2,476.00 ms result it is 53.0% lower; differences in runtime conditions likely matter. Startup verification cost is accepted, not eliminated. The synthetic library-scoped read is not production startup.

## Closeout and deferred work

- Accept the current IndexedDB architecture (shared async repository interfaces, compact review encoding, scoped sessions, atomic targeted mutations, revision checking, backup/migration and recovery). Practice remains ephemeral; Review alone persists scheduling/history.
- Do not change the approved scheduler. Do not undertake further premature performance optimizations. Revisit persisted/incremental integrity metadata, pagination or aggregation for a hosted database when actual workload requires it.
- Hosted database, authentication, server-authoritative user ownership/idempotency, cross-device synchronization, and Grammar/Kanji storage integration remain future work, not verified implemented features.
- F.7D — Real-browser UI/UX and accessibility audit is next: exercise keyboard and IME/focus, dialogs, folder interactions, tab persistence, review undo and dynamic due counts, Practice/MCQ/typed navigation, responsive layouts, and action controls.
- F.7E — Final architecture/setup and migration guidelines, reuse checklist, remaining issue review, and stable vocabulary checkpoint. See [F.7A](f7a-functional-audit.md) and [F.7B](f7b-architecture-audit.md) for the original remaining audit gates.
- No runtime change in this closeout; no new regression execution required solely for documentation. Owner should apply this documentation patch and commit/push their repository. No remote push performed here.
