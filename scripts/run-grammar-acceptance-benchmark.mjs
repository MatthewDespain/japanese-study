import { parseOptions, runBenchmarks, saveReport } from './benchmarks/runner.mjs'
import { createServer } from 'vite'

let server
try {
  const args=process.argv.slice(2)
  const options=parseOptions(['--size','100,1000,5000,10000','--history','0','--runs','7','--warmups','2',...args])
  if(options.history!==0||options.core)throw new Error('Grammar acceptance benchmark measures full read-only projections with no history; use --history 0 and omit --core.')
  server=await createServer({configFile:false,appType:'custom',server:{middlewareMode:true,ws:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]}})
  const {grammarAcceptanceBenchmark}=await server.ssrLoadModule('/src/features/grammar/benchmarks/grammarAcceptanceBenchmark.ts')
  const report=await runBenchmarks(grammarAcceptanceBenchmark,options)
  await saveReport(report,options.out)
  console.log('Reports: '+options.out+'.json and '+options.out+'.csv')
}catch(error){console.error(error);process.exitCode=1}
finally{await server?.close()}
