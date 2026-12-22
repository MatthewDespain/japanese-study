import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { createServer } from 'vite'

let server
try{
  const args=process.argv.slice(2)
  const usage='npm run storage:reads:reference -- [--out benchmark-results/F7C7D-Reads-Reference] [--runs 3] [--warmups 1]'
  if(args.includes('--help'))console.log(usage)
  else{
    const opts={'--out':'benchmark-results/F7C7D-Reads-Reference','--runs':'3','--warmups':'1'}
    for(let i=0;i<args.length;i+=2){if(!Object.hasOwn(opts,args[i])||!args[i+1]||args[i+1].startsWith('--'))throw new Error(usage);opts[args[i]]=args[i+1]}
    const runs=Number(opts['--runs']),warmups=Number(opts['--warmups'])
    server=await createServer({configFile:false,appType:'custom',server:{middlewareMode:true,ws:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]}})
    const {runReadDataset,READ_CASES}=await server.ssrLoadModule('/src/features/vocabulary/benchmarks/vocabularyReadBenchmark.ts')
    const {createMemoryRepository}=await server.ssrLoadModule('/src/shared/storage/repository/tests/memoryRepository.ts')
    const report={schemaVersion:2,milestone:'F.7C.7D',kind:'memory-reference-not-native',seed:42,runs,warmups,generatedAt:new Date().toISOString(),runtime:{node:process.version,platform:process.platform,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone},datasets:[]}
    for(const options of READ_CASES)report.datasets.push(await runReadDataset(createMemoryRepository(),options,runs,warmups,console.log))
    const out=opts['--out']
    await mkdir(dirname(out),{recursive:true})
    await writeFile(out+'.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'})
    const rows=[['words','history','operation','calls','records_returned','result_utf8_bytes','total_median_ms','total_p95_ms','adapter_median_ms','outside_read_median_ms']]
    for(const d of report.datasets)for(const o of d.operations)rows.push([d.size,d.history,o.name,o.metrics.calls,o.metrics.recordsReturned,o.resultUtf8Bytes,o.timing.total.medianMs,o.timing.total.p95Ms,o.timing.adapterRead.medianMs,o.timing.outsideRead.medianMs])
    await writeFile(out+'.csv',rows.map(r=>r.join(',')).join('\n')+'\n',{flag:'wx'})
  }
}catch(error){console.error('Reference benchmark failed:',error);process.exitCode=1}
finally{await server?.close()}
