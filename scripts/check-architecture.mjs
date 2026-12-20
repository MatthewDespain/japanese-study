import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const src = fileURLToPath(new URL('../src/', import.meta.url))
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(item => item.isDirectory() ? files(join(dir, item.name)) : [join(dir, item.name)])
}
const sources = files(join(src, 'shared')).filter(file => /\.tsx?$/.test(file))
const errors = []
for (const file of sources) {
  const imported = ts.preProcessFile(readFileSync(file, 'utf8'), true, true).importedFiles
  for (const { fileName } of imported) {
    if (!fileName.startsWith('.')) continue // External dependencies are allowed; the project uses relative internal imports.
    const target = relative(src, resolve(dirname(file), fileName)).split(sep)[0]
    if (target !== 'shared') errors.push(`${relative(src, file)} -> ${fileName}`)
  }
}
if (errors.length) {
  console.error('Shared modules must not depend on app or feature modules:\n' + errors.join('\n'))
  process.exitCode = 1
} else console.log(`ARCHITECTURE CHECK PASSED: ${sources.length} shared TypeScript/TSX files; no outward relative imports.`)
