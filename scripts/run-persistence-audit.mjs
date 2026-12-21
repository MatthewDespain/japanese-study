import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import os from 'node:os'
const usage = 'npm run storage:performance -- [--out benchmark-results/F7C4B-Local] [--runs 10] [--warmups 2]\nSynthetic in-memory snapshots only; 16 exact-history configurations.'
let server
try {
  const args = process.argv.slice(2)
  if (args.includes('--help')) console.log(usage)
  else {
    const options = { '--out': 'benchmark-results/F7C4B-Local', '--runs': '10', '--warmups': '2' }
    for (let i=0;i<args.length;i+=2) {
      if (!Object.hasOwn(options,args[i]) || !args[i+1] || args[i+1].startsWith('--')) throw new Error(usage)
      options[args[i]]=args[i+1]
    }
    const runs=Number(options['--runs']), warmups=Number(options['--warmups']), out=options['--out']
    if (!Number.isSafeInteger(runs)||runs<1||runs>100||!Number.isSafeInteger(warmups)||warmups<0||warmups>20) throw new Error(usage)
    const { createServer } = await import('vite')
    server = await createServer({ configFile:false, appType:'custom', server:{middlewareMode:true,ws:false,watch:null}, optimizeDeps:{noDiscovery:true,include:[]} })
    const { measurePersistence } = await server.ssrLoadModule('/src/features/vocabulary/benchmarks/vocabularyPersistenceAudit.ts')
    const { decodeVocabulary } = await server.ssrLoadModule('/src/features/vocabulary/storage/vocabStorage.ts')
    const report={schemaVersion:1,generatedAt:new Date().toISOString(),runtime:{node:process.version,platform:process.platform,cpu:os.cpus()[0]?.model,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone},seed:42,runs,warmups,datasets:[]}
    for (const size of [100,1000,5000,10000]) for (const history of [0,5,10,25]) {
      const result=measurePersistence(size,history,runs,warmups,decodeVocabulary)
      report.datasets.push(result)
      console.log(`${size} words / ${history} reviews per card: ${result.operations.length} operations`)
    }
    await mkdir(dirname(out),{recursive:true})
    const rows=[['words','history','operation','median_ms','p95_ms','reads','writes','read_code_units','written_code_units','written_utf8','logical_payload_utf8','amplification']]
    for(const d of report.datasets) for(const o of d.operations) rows.push([d.size,d.history,o.name,o.medianMs,o.p95Ms,o.reads,o.writes,o.readCodeUnits,o.writtenCodeUnits,o.writtenUtf8,o.logicalPayloadUtf8,o.amplification])
    await writeFile(`${out}.json`,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
    await writeFile(`${out}.csv`,rows.map(row=>row.map(v=>typeof v==='string'?'"'+v.replaceAll('"','""')+'"':v??'').join(',')).join('\n')+'\n',{flag:'wx'})
  }
} catch(error){console.error('Persistence audit failed:',error);process.exitCode=1}
finally{await server?.close()}
