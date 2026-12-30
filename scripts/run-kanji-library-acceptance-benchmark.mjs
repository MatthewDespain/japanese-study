import { parseOptions, runBenchmarks, saveReport } from './benchmarks/runner.mjs'
import { createServer } from 'vite'

let server
try {
  const options=parseOptions(['--size','100,1000,5000,10000','--history','0','--runs','7','--warmups','2',...process.argv.slice(2)])
  if(options.history!==0||options.core)throw new Error('Kanji Library acceptance measures in-memory projections without history; use --history 0 and omit --core.')
  server=await createServer({configFile:false,appType:'custom',server:{middlewareMode:true,ws:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]}})
  const {kanjiLibraryAcceptanceBenchmark}=await server.ssrLoadModule('/src/features/kanji/benchmarks/kanjiLibraryAcceptanceBenchmark.ts')
  const report=await runBenchmarks(kanjiLibraryAcceptanceBenchmark,options)
  await saveReport(report,options.out)
  console.log('Reports: '+options.out+'.json and '+options.out+'.csv')
}catch(error){console.error(error);process.exitCode=1}
finally{await server?.close()}
