import { dirname, relative, resolve, sep } from 'node:path'
import ts from 'typescript'

/** Paths are relative to src and use forward slashes for platform parity. */
export function allowsSourceDependency(source, target) {
  const [layer, feature] = source.split('/')
  const [targetLayer, targetFeature] = target.split('/')
  if (layer === 'shared') return targetLayer === 'shared'
  if (layer === 'features') return targetLayer === 'shared' || (targetLayer === 'features' && feature === targetFeature)
  return true // app, layouts and main are composition entry points
}

const portable = path => path.split(sep).join('/')

export function inspectSourceDependencies(src, file, content) {
  const source = portable(relative(src, file))
  const imports = ts.preProcessFile(content, true, true).importedFiles
  return imports.flatMap(({ fileName }) => {
    if (!fileName.startsWith('.')) return [] // package imports; no internal aliases configured
    const target = portable(relative(src, resolve(dirname(file), fileName)))
    return allowsSourceDependency(source, target) ? [] : [source + ' -> ' + fileName]
  })
}
