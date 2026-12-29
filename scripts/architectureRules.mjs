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

/**
 * Vite and TypeScript resolve extensionless imports by module basename.
 * Windows' case-insensitive file systems can conflate e.g. Tabs.tsx and
 * tabs.ts even though Linux resolves them to different modules.
 */
export function inspectPortableModuleNames(src, files) {
  const groups = new Map()
  for (const file of files) {
    const path = portable(relative(src, file))
    if (!/\.(?:[cm]?[jt]s|[jt]sx)$/i.test(path)) continue
    const key = path.replace(/\.(?:[cm]?[jt]s|[jt]sx)$/i, '').toLowerCase()
    if (!groups.has(key)) groups.set(key, new Set())
    groups.get(key).add(path)
  }
  return [...groups.values()]
    .filter(paths => paths.size > 1)
    .map(paths => 'Ambiguous portable module basename: ' + [...paths].sort().join(' <-> '))
    .sort()
}

/** Local CSS imports must resolve relative to the importing stylesheet, with
 * exact on-disk casing. Package imports are resolved by Vite separately. */
export function inspectLocalCssImports(src, file, content, availableFiles) {
  const source=portable(relative(src,file))
  const available=new Set(availableFiles.map(path=>portable(relative(src,path))))
  const stripped=content.replace(/\/\*[\s\S]*?\*\//g,'')
  const imports=stripped.matchAll(/@import\s+(?:url\(\s*)?(?:"([^"]+)"|'([^']+)'|([^\s;)]+))/gi)
  return [...imports].flatMap(match=>{
    const specifier=match[1]??match[2]??match[3]
    if(!specifier.startsWith('./')&&!specifier.startsWith('../'))return []
    const target=portable(relative(src,resolve(dirname(file),specifier)))
    return available.has(target)?[]:[source+' -> '+specifier+' (missing or case-mismatched stylesheet)']
  })
}
