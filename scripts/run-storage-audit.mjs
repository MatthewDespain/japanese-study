import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import os from 'node:os'

const usage = 'npm run storage:audit -- [--out benchmark-results/F7C4A-Local]\nMeasures 36 exact-history configurations and 4 original uniform-history controls; no browser storage writes.'
let server
try {
  const args = process.argv.slice(2)
  if (args.includes('--help')) console.log(usage)
  else {
    if (args.length !== 0 && (args.length !== 2 || args[0] !== '--out' || !args[1] || args[1].startsWith('--'))) throw new Error(usage)
    const out = args[1] ?? 'benchmark-results/F7C4A-Local'
    const { createServer } = await import('vite')
    server = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } })
    const { measureVocabularyStorage } = await server.ssrLoadModule('/src/features/vocabulary/benchmarks/vocabularyStorageAudit.ts')
    const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), runtime: { node: process.version, platform: process.platform, cpu: os.cpus()[0]?.model, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }, seed: 42, datasets: [] }
    const run = (size, history, distribution) => {
      const result = measureVocabularyStorage(size, history, 42, distribution)
      report.datasets.push(result)
      console.log(`${size} words / ${history} ${distribution}: ${result.historyRecords} records, ${(result.total.utf16BytesEstimate / 1048576).toFixed(2)} MiB estimated UTF-16`)
    }
    for (const size of [100, 1000, 5000, 10000]) run(size, 5, 'uniform')
    for (const size of [100, 500, 1000, 2500, 5000, 10000]) for (const history of [0, 5, 10, 25, 50, 100]) run(size, history, 'exact')
    await mkdir(dirname(out), { recursive: true })
    const rows = [['words','cards','distribution','history_parameter','records','average_history','component','utf8_bytes','utf16_code_units','utf16_bytes_estimate']]
    for (const d of report.datasets) for (const [key, v] of Object.entries({ ...d.components, total: d.total, totalWithDailyMetadata: d.totalWithDailyMetadata })) rows.push([d.size,d.cards,d.historyDistribution,d.history,d.historyRecords,d.averageHistory,key,v.utf8Bytes,v.utf16CodeUnits,v.utf16BytesEstimate])
    await writeFile(`${out}.json`, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
    await writeFile(`${out}.csv`, rows.map(row => row.join(',')).join('\n') + '\n', { flag: 'wx' })
  }
} catch (error) { console.error('Storage audit failed:', error); process.exitCode = 1 }
finally { await server?.close() }
