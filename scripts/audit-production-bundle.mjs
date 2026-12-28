// Run after npm run build. Uses Vite's production manifest, not source-code
// guesses about whether a dependency actually ends up in a startup chunk.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const dist = new URL('../dist/', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('.vite/manifest.json', dist), 'utf8'))
const entry = 'index.html'
const routes = [
  'src/features/dashboard/Dashboard.tsx',
  'src/features/vocabulary/Vocab.tsx',
  'src/features/grammar/Grammar.tsx',
  'src/features/kanji/Kanji.tsx',
  'src/features/statistics/Statistics.tsx',
  'src/features/settings/Settings.tsx',
]
const excel = 'src/shared/import/excelImport.ts'
const vocabularyStorage = 'src/features/vocabulary/storage/live/vocabularyAuthority.ts'
const budgetBytes = 500_000

function eagerClosure(id, visited = new Set()) {
  if (visited.has(id)) return visited
  const chunk = manifest[id]
  if (!chunk) throw new Error('Missing manifest chunk: ' + id)
  visited.add(id)
  for (const dependency of chunk.imports ?? []) eagerClosure(dependency, visited)
  return visited
}

function filesFor(ids) {
  return [...new Set([...ids].flatMap(id => {
    const chunk = manifest[id]
    return [chunk.file, ...(chunk.css ?? [])]
  }))].filter(file => /\.(js|css)$/.test(file))
}

function summarize(files) {
  const result = { jsBytes: 0, jsGzipBytes: 0, cssBytes: 0, cssGzipBytes: 0 }
  for (const file of files) {
    const bytes = readFileSync(new URL(file, dist))
    const kind = file.endsWith('.js') ? 'js' : 'css'
    result[kind + 'Bytes'] += bytes.length
    result[kind + 'GzipBytes'] += gzipSync(bytes).length
  }
  return result
}

const eager = eagerClosure(entry)
const failures = []
for (const route of routes) {
  if (eager.has(route) || !manifest[entry].dynamicImports?.includes(route) ||
      !manifest[route]?.isDynamicEntry) failures.push('Route is not independently lazy: ' + route)
}
for (const id of [excel, vocabularyStorage]) {
  if (!manifest[id]?.isDynamicEntry || eager.has(id) ||
      routes.some(route => eagerClosure(route).has(id))) failures.push('Expected on-demand dependency: ' + id)
}

const output = readdirSync(new URL('assets/', dist))
const scripts = output.filter(file => file.endsWith('.js'))
const styles = output.filter(file => file.endsWith('.css'))
const fonts = output.filter(file => /\.(woff2?)$/.test(file))
for (const file of [...scripts, ...styles]) {
  if (statSync(new URL(join('assets', file).replaceAll('\\', '/'), dist)).size > budgetBytes) {
    failures.push('Bundle exceeds 500 kB: ' + file)
  }
}
if (fonts.some(file => file.endsWith('.woff'))) failures.push('Unexpected legacy WOFF font asset')
if (!fonts.some(file => file.startsWith('noto-sans-jp-')) ||
    !fonts.some(file => file.startsWith('inter-'))) failures.push('Expected bundled font families missing')

console.log('Production entry (static dependencies only):', summarize(filesFor(eager)))
console.table(routes.map(route => ({
  route: route.split('/').at(-1),
  ...summarize(filesFor(eagerClosure(route))),
})))
console.log('Route measurements include the entry and static shared code; exclude fonts and later dynamic imports.')
console.log('Largest output files:', [...scripts, ...styles].map(file => ({
  file, bytes: statSync(new URL('assets/' + file, dist)).size,
})).sort((a, b) => b.bytes - a.bytes).slice(0, 6))
console.log('Font files:', fonts.length)
if (failures.length) {
  for (const failure of failures) console.error(failure)
  process.exitCode = 1
} else {
  console.log('PRODUCTION BUNDLE AUDIT PASSED')
}
