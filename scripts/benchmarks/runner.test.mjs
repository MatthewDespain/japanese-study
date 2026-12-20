import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseOptions, summarizeSamples, measureCollections, runBenchmarks, reportCsv, saveReport } from './runner.mjs'

test('CLI validates and deduplicates sizes, bounds memory, validates options', () => {
  assert.deepEqual(parseOptions(['--size','100,100,5000']).sizes,[100,5000])
  for (const args of [['--size','0'],['--seed','-1'],['--runs','0'],['--history','101'],['--size','50000','--history','100'],['--suite','unknown'],['--out'],['--typo']]) assert.throws(() => parseOptions(args))
})
test('median and nearest-rank p95 use raw samples', () => {
  assert.deepEqual(summarizeSamples([3,1,4,2]),{ medianMs:2.5,p95Ms:4,minMs:1,maxMs:4,samplesMs:[3,1,4,2] })
  assert.equal(summarizeSamples([5]).medianMs,5)
  assert.throws(() => summarizeSamples([]))
})
test('UTF-8 bytes and UTF-16 units differ; fingerprints are stable', () => {
  const a = measureCollections({ vocabulary: ['地理'] })
  assert.equal(a.total.utf8Bytes,10)
  assert.equal(a.total.utf16CodeUnits,6)
  assert.equal(a.total.utf16BytesEstimate,12)
  assert.equal(a.fingerprint,measureCollections({ vocabulary: ['地理'] }).fingerprint)
  assert.notEqual(a.fingerprint,measureCollections({ vocabulary: ['島'] }).fingerprint)
})
test('runner records warmups, samples and skipped operations', async () => {
  let calls = 0
  const adapter = { name:'test',create:()=>({ data:[1] }),summarize:()=>({historyRecords:0}),collections:f=>f,operations:()=>[{name:'normal',group:'library',run:()=>++calls},{name:'slow',group:'library',expensive:true,run:()=>{throw new Error('Should skip')}}] }
  const report = await runBenchmarks(adapter,parseOptions(['--size','25000','--runs','3','--warmups','2']),()=>{})
  assert.equal(calls,5)
  assert.equal(report.datasets[0].operations[0].samplesMs.length,3)
  assert.equal(report.datasets[0].operations[1].status,'skipped')
  assert.match(reportCsv(report),/"slow","skipped"/)
})
test('runner rejects fixture mutation', async () => {
  const adapter = { name:'test',create:()=>({data:[]}),summarize:()=>({}),collections:f=>f,operations:f=>[{name:'mutate',group:'library',run:()=>f.data.push(1)}] }
  await assert.rejects(runBenchmarks(adapter,parseOptions(['--size','1','--runs','1','--warmups','0']),()=>{}),/mutated fixture/)
})


test('reports are written as JSON and CSV without overwriting prior results', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'japanese-study-benchmark-'))
  try {
    const prefix = join(dir, 'baseline')
    const report = { profile: 'core', options: { seed: 42, history: 0 }, datasets: [] }
    await saveReport(report, prefix)
    assert.deepEqual(JSON.parse(await readFile(`${prefix}.json`, 'utf8')), report)
    assert.match(await readFile(`${prefix}.csv`, 'utf8'), /"profile","size"/)
    await assert.rejects(saveReport(report, prefix), { code: 'EEXIST' })
  } finally { await rm(dir, { recursive: true, force: true }) }
})
