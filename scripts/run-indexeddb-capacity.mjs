import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import os from 'node:os'
import { createServer } from 'vite'

const usage = 'npm run storage:capacity -- [--out benchmark-results/F7C6A-Local]\n40 deterministic synthetic datasets; measures JSON representation bytes, not browser disk usage.'
let server
try {
  const args = process.argv.slice(2)
  if (args.includes('--help')) console.log(usage)
  else {
    if (args.length && (args.length !== 2 || args[0] !== '--out' || !args[1] || args[1].startsWith('--'))) throw new Error(usage)
    const out = args[1] ?? 'benchmark-results/F7C6A-Local'
    server = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } })
    const { measureIndexedDbCapacity, CAPACITY_CASES, CAPACITY_SEED } = await server.ssrLoadModule('/src/features/vocabulary/benchmarks/vocabularyIndexedDbCapacity.ts')
    const report = { schemaVersion: 1, kind: 'json-representation-capacity', seed: CAPACITY_SEED, generatedAt: new Date().toISOString(), runtime: { node: process.version, platform: process.platform, cpu: os.cpus()[0]?.model, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }, datasets: [] }
    for (const options of CAPACITY_CASES) {
      const d = measureIndexedDbCapacity(options)
      report.datasets.push(d)
      console.log(`${d.size} words / ${d.history} ${d.distribution}: ${d.historyRecords} reviews, ${(d.stagedEnvelopeTotal.utf8Bytes/1048576).toFixed(2)} MiB encoded JSON`)
    }
    const rows = [['words','distribution','history_parameter','history_records','component','record_or_key_count','utf8_bytes','utf16_code_units','estimated_utf16_bytes']]
    for (const d of report.datasets) {
      const row = (label, size, count = '') => rows.push([d.size,d.distribution,d.history,d.historyRecords,label,count,size.utf8Bytes,size.utf16CodeUnits,size.utf16CodeUnits*2])
      for (const [store,m] of Object.entries(d.stores)) {
        row(store + ':envelope',m.envelope,m.records)
        row(store + ':primary-key-proxy',m.primaryKeyJson,m.records)
        row(store + ':secondary-key-proxy',m.secondaryKeyJson,m.secondaryEntries)
      }
      for (const label of ['legacyBase','legacyWithDailyMetadata','legacyHistory','verboseReviewEnvelope','compactReviewEnvelope','domainEnvelopes','primaryKeyJson','secondaryKeyJson','stagedEnvelopeTotal','reviewReceiptScenarioEnvelopeTotal']) row(label,d[label])
      row('stagedMetadata',d.metadata.stagedOnly.envelope,d.metadata.stagedOnly.receipts)
      row('reviewReceiptScenarioMetadata',d.metadata.oneReceiptPerReview.envelope,d.metadata.oneReceiptPerReview.receipts)
      row('stagedMetadataPrimaryKeyProxy',d.metadata.stagedOnly.primaryKeyJson)
      row('reviewReceiptScenarioMetadataPrimaryKeyProxy',d.metadata.oneReceiptPerReview.primaryKeyJson)
    }
    await mkdir(dirname(out), { recursive: true })
    await writeFile(out+'.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'})
    await writeFile(out+'.csv',rows.map(r=>r.join(',')).join('\n')+'\n',{flag:'wx'})
  }
} catch (error) { console.error('IndexedDB capacity audit failed:',error); process.exitCode=1 }
finally { await server?.close() }
