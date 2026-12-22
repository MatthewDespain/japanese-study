import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import os from 'node:os'
import { createServer } from 'vite'

const usage='npm run storage:transactions:reference -- [--out benchmark-results/F7C7D-Transactions-Reference] [--runs 3] [--warmups 1]\nTest-only Map repository, not IndexedDB performance.'
let server
try{
  const args=process.argv.slice(2)
  if(args.includes('--help'))console.log(usage)
  else{
    const opts={'--out':'benchmark-results/F7C7D-Transactions-Reference','--runs':'3','--warmups':'1'}
    for(let i=0;i<args.length;i+=2){if(!Object.hasOwn(opts,args[i])||!args[i+1]||args[i+1].startsWith('--'))throw new Error(usage);opts[args[i]]=args[i+1]}
    const runs=Number(opts['--runs']),warmups=Number(opts['--warmups'])
    server=await createServer({configFile:false,appType:'custom',server:{middlewareMode:true,ws:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]}})
    const {runTransactionDataset,TRANSACTION_CASES,validateTransactionOptions}=await server.ssrLoadModule('/src/features/vocabulary/benchmarks/vocabularyTransactionBenchmark.ts')
    const {createMemoryRepository}=await server.ssrLoadModule('/src/shared/storage/repository/tests/memoryRepository.ts')
    const report={schemaVersion:2,milestone:'F.7C.7D',kind:'memory-reference-not-native',seed:42,runs,warmups,generatedAt:new Date().toISOString(),runtime:{node:process.version,platform:process.platform,cpu:os.cpus()[0]?.model,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone},datasets:[]}
    for(const options of TRANSACTION_CASES){
      validateTransactionOptions(options,runs,warmups)
      const repo=createMemoryRepository()
      report.datasets.push(await runTransactionDataset(repo,repo,options,runs,warmups,message=>console.log(message)))
    }
    const out=opts['--out']
    await mkdir(dirname(out),{recursive:true})
    await writeFile(out+'.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'})
    const rows=[['words','history','operation','domain_mutations','record_envelope_utf8','delete_key_utf8','request_min_utf8','request_max_utf8','total_median_ms','total_p95_ms','pre_commit_median_ms','adapter_commit_median_ms','post_commit_median_ms','command_read_calls','command_history_rows','command_read_median_ms']]
    for(const d of report.datasets)for(const o of d.operations)rows.push([d.size,d.history,o.name,o.metrics.domainMutations,o.metrics.envelopeUtf8Bytes,o.metrics.deleteKeyUtf8Bytes,o.requestUtf8Bytes.min,o.requestUtf8Bytes.max,o.timing.total.medianMs,o.timing.total.p95Ms,o.timing.preCommit?.medianMs??'',o.timing.adapterCommit?.medianMs??'',o.timing.postCommit?.medianMs??'',o.commandReads?.calls??'',o.commandReads?.historyRows??'',o.timing.commandRead?.medianMs??''])
    await writeFile(out+'.csv',rows.map(r=>r.join(',')).join('\n')+'\n',{flag:'wx'})
  }
}catch(error){console.error('Reference benchmark failed:',error);process.exitCode=1}
finally{await server?.close()}
