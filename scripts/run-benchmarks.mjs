import { parseOptions, runBenchmarks, saveReport, USAGE } from './benchmarks/runner.mjs'

let server
try {
  if (process.argv.includes('--help')) console.log(USAGE)
  else {
    const options = parseOptions(process.argv.slice(2))
    const { createServer } = await import('vite')
    server = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } })
    const module = await server.ssrLoadModule(options.core ? '/src/features/vocabulary/benchmarks/vocabularyBenchmarkCore.ts' : '/src/features/vocabulary/benchmarks/vocabularyBenchmark.ts')
    const adapter = options.core ? module.vocabularyCoreBenchmark : module.vocabularyBenchmark
    const report = await runBenchmarks(adapter, options)
    await saveReport(report, options.out)
    console.log(`\nBenchmark reports: ${options.out}.json and ${options.out}.csv`)
  }
} catch (error) {
  console.error('Benchmark failed:', error)
  process.exitCode = 1
} finally {
  await server?.close()
}
