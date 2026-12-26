import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inspectSourceDependencies, inspectPortableModuleNames } from './architectureRules.mjs'

const src = fileURLToPath(new URL('../src/', import.meta.url))
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(item => item.isDirectory() ? files(join(dir, item.name)) : [join(dir, item.name)])
}
const sources = ['shared','features'].flatMap(layer => files(join(src, layer))).filter(file => /\.tsx?$/.test(file))
const portableErrors = inspectPortableModuleNames(src, files(src))
const errors = sources.flatMap(file => inspectSourceDependencies(src, file, readFileSync(file, 'utf8')))
if (portableErrors.length) console.error('Cross-platform module resolution check failed:\n' + portableErrors.join('\n'))
if (errors.length || portableErrors.length) {
  if (errors.length) console.error('Shared code must stay in shared; features may only import their own feature and shared code:\n' + errors.join('\n'))
  process.exitCode = 1
} else console.log('ARCHITECTURE CHECK PASSED: ' + sources.length + ' shared/feature TypeScript/TSX files; no forbidden relative imports or ambiguous portable module basenames.')
