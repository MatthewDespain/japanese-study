import { performance } from 'node:perf_hooks'
import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import os from 'node:os'

export const DEFAULT_SIZES = [100, 1000, 5000, 10000, 25000, 50000]
export const USAGE = `npm run benchmark -- [--size 1000,5000] [--seed 42] [--history 5] [--runs 5]
  [--warmups 1] [--suite all|library|study|storage|integrity] [--core]
  [--include-expensive] [--out benchmark-results/custom]
History is a maximum per card (uniform count from 0 to maximum).
Expensive folder operations are skipped above 10000 words unless explicitly enabled.
--core omits dependency-heavy search, import validation, UI comparators and production decode.
--out is a file prefix; .json and .csv are appended. Existing output is not overwritten.`

export function parseOptions(args) {
  const options = { sizes: DEFAULT_SIZES.slice(), seed: 42, history: 5, runs: 5, warmups: 1, suite: 'all', core: false, includeExpensive: false, out: `benchmark-results/run-${new Date().toISOString().replace(/[:.]/g, '-')}` }
  const number = (value, low, high) => {
    if (!/^\d+$/.test(value ?? '') || !Number.isSafeInteger(Number(value)) || Number(value) < low || Number(value) > high) throw new Error(`Expected integer ${low}–${high}, got ${value}`)
    return Number(value)
  }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--core') options.core = true
    else if (arg === '--include-expensive') options.includeExpensive = true
    else if (arg === '--size') options.sizes = [...new Set((args[++i] ?? '').split(',').map(value => number(value, 1, 50000)))]
    else if (arg === '--seed') options.seed = number(args[++i], 0, 0xffffffff)
    else if (arg === '--history') options.history = number(args[++i], 0, 100)
    else if (arg === '--runs') options.runs = number(args[++i], 1, 100)
    else if (arg === '--warmups') options.warmups = number(args[++i], 0, 20)
    else if (arg === '--suite') { options.suite = args[++i]; if (!['all', 'library', 'study', 'storage', 'integrity'].includes(options.suite)) throw new Error('Invalid benchmark suite') }
    else if (arg === '--out') { options.out = args[++i]; if (!options.out || options.out.startsWith('--')) throw new Error('Missing output prefix') }
    else throw new Error(`Unknown argument ${arg}`)
  }
  if (options.sizes.some(size => size * 2 * options.history > 2_000_000)) throw new Error('Limit maximum possible review records to 2 million per fixture; use smaller --size or --history')
  return options
}

export function summarizeSamples(samples) {
  if (!samples.length || samples.some(value => !Number.isFinite(value) || value < 0)) throw new Error('Invalid timing samples')
  const ordered = [...samples].sort((a,b) => a-b)
  const middle = Math.floor(ordered.length / 2)
  return { medianMs: ordered.length % 2 ? ordered[middle] : (ordered[middle-1] + ordered[middle]) / 2, p95Ms: ordered[Math.ceil(ordered.length * 0.95) - 1], minMs: ordered[0], maxMs: ordered.at(-1), samplesMs: samples }
}

export function measureCollections(collections) {
  const hash = createHash('sha256')
  const storage = {}
  for (const key of Object.keys(collections).sort()) {
    const raw = JSON.stringify(collections[key])
    hash.update(JSON.stringify([key, raw]))
    storage[key] = { utf8Bytes: Buffer.byteLength(raw, 'utf8'), utf16CodeUnits: raw.length, utf16BytesEstimate: raw.length * 2 }
  }
  const total = Object.values(storage).reduce((sum, item) => ({ utf8Bytes: sum.utf8Bytes + item.utf8Bytes, utf16CodeUnits: sum.utf16CodeUnits + item.utf16CodeUnits, utf16BytesEstimate: sum.utf16BytesEstimate + item.utf16BytesEstimate }), { utf8Bytes: 0, utf16CodeUnits: 0, utf16BytesEstimate: 0 })
  return { storage, total, fingerprint: hash.digest('hex') }
}

// Adapter initialization and fixture generation are excluded from operation timings.
// Each operation returns its result synchronously; awaiting async results also supports future adapters.
export async function runBenchmarks(adapter, options, log = console.log) {
  const report = { schemaVersion: 1, adapter: adapter.name, profile: options.core ? 'core' : 'full', generatedAt: new Date().toISOString(), runtime: { node: process.version, platform: process.platform, arch: process.arch, cpu: os.cpus()[0]?.model, logicalCPUs: os.cpus().length, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }, options: { ...options, out: undefined }, datasets: [] }
  for (const size of options.sizes) {
    log(`\n=== ${adapter.name}: ${size.toLocaleString()} entries ===`)
    const start = performance.now()
    const fixture = adapter.create({ size, seed: options.seed, history: options.history })
    const generationMs = performance.now() - start
    const measured = measureCollections(adapter.collections(fixture))
    const dataset = { size, generationMs, summary: adapter.summarize(fixture), ...measured, operations: [] }
    const operations = adapter.operations(fixture)
    if (new Set(operations.map(operation => operation.name)).size !== operations.length) throw new Error('Duplicate benchmark operation names')
    for (const op of operations) {
      if (options.suite !== 'all' && op.group !== options.suite) continue
      if (op.expensive && size > 10000 && !options.includeExpensive) {
        dataset.operations.push({ name: op.name, group: op.group, status: 'skipped', reason: 'expensive above 10000 entries; use --include-expensive' })
        continue
      }
      for (let i = 0; i < options.warmups; i++) await op.run()
      const samples = []
      for (let i = 0; i < options.runs; i++) {
        const before = performance.now()
        const result = op.run()
        if (result && typeof result.then === 'function') await result
        samples.push(performance.now() - before)
      }
      const result = { name: op.name, group: op.group, status: 'measured', ...summarizeSamples(samples) }
      dataset.operations.push(result)
      log(`${op.name}: median ${result.medianMs.toFixed(3)} ms, p95 ${result.p95Ms.toFixed(3)} ms`)
    }
    if (measureCollections(adapter.collections(fixture)).fingerprint !== measured.fingerprint) throw new Error(`Benchmark mutated fixture at size ${size}`)
    report.datasets.push(dataset)
  }
  return report
}

const csvCell = value => `"${String(value ?? '').replaceAll('"', '""')}"`
export function reportCsv(report) {
  const rows = [['profile','size','seed','history_max','actual_history_records','utf8_bytes','utf16_code_units','fingerprint','group','operation','status','median_ms','p95_ms','min_ms','max_ms','samples','reason']]
  for (const dataset of report.datasets) for (const op of dataset.operations) rows.push([report.profile,dataset.size,report.options.seed,report.options.history,dataset.summary.historyRecords,dataset.total.utf8Bytes,dataset.total.utf16CodeUnits,dataset.fingerprint,op.group,op.name,op.status,op.medianMs,op.p95Ms,op.minMs,op.maxMs,op.samplesMs?.length,op.reason])
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

export async function saveReport(report, prefix) {
  await mkdir(dirname(prefix), { recursive: true })
  // Refuse to overwrite an earlier benchmark comparison.
  await writeFile(`${prefix}.json`, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
  await writeFile(`${prefix}.csv`, reportCsv(report), { flag: 'wx' })
}
