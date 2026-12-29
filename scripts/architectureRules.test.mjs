import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolve, join } from 'node:path'
import { allowsSourceDependency, inspectSourceDependencies, inspectPortableModuleNames, inspectLocalCssImports } from './architectureRules.mjs'

test('shared dependencies only point to shared', () => {
  assert.equal(allowsSourceDependency('shared/import/a.ts','shared/storage/b.ts'), true)
  assert.equal(allowsSourceDependency('shared/import/a.ts','features/grammar/b.ts'), false)
  assert.equal(allowsSourceDependency('shared/import/a.ts','app/b.ts'), false)
  assert.equal(allowsSourceDependency('shared/import/a.ts','../outside.ts'), false)
})
test('features cannot depend on siblings or app', () => {
  assert.equal(allowsSourceDependency('features/grammar/a.ts','features/grammar/b.ts'), true)
  assert.equal(allowsSourceDependency('features/grammar/a.ts','shared/b.ts'), true)
  assert.equal(allowsSourceDependency('features/grammar/a.ts','features/vocabulary/b.ts'), false)
  assert.equal(allowsSourceDependency('features/grammar/a.ts','features/kanji/b.ts'), false)
  assert.equal(allowsSourceDependency('features/vocabulary/a.ts','app/b.ts'), false)
  assert.equal(allowsSourceDependency('features/vocabulary/a.ts','layouts/b.ts'), false)
})
test('application composition can use multiple features', () => {
  assert.equal(allowsSourceDependency('app/collection/a.ts','features/grammar/b.ts'), true)
  assert.equal(allowsSourceDependency('app/collection/a.ts','features/vocabulary/b.ts'), true)
})
test('scanner catches imports, type imports, reexports and literal lazy imports', () => {
  const src=resolve('src')
  const file=join(src,'features','grammar','library','test.ts')
  const findings=inspectSourceDependencies(src,file,[
    "import type { A } from '../../vocabulary/a'",
    "export { b } from '../../kanji/b'",
    "const c = import('../../../app/c')",
    "import { d } from '../../../shared/d'",
    "import { e } from '../e'",
    "import React from 'react'"
  ].join('\n'))
  assert.deepEqual(findings,[
    'features/grammar/library/test.ts -> ../../vocabulary/a',
    'features/grammar/library/test.ts -> ../../kanji/b',
    'features/grammar/library/test.ts -> ../../../app/c'
  ])
})

test('portable module scanner catches Windows case-insensitive extensionless import collisions', () => {
  const src=resolve('src')
  const modulePaths=['shared/navigation/StudyPageTabs.tsx','shared/navigation/studyPageTabs.ts']
  assert.deepEqual(inspectPortableModuleNames(src,modulePaths.map(p=>join(src,p))),[
    'Ambiguous portable module basename: shared/navigation/StudyPageTabs.tsx <-> shared/navigation/studyPageTabs.ts'
  ])
})

test('portable module scanner catches same-extension case-only collisions and same-case basename collisions', () => {
  const src=resolve('src')
  const modulePaths=['shared/A.ts','shared/a.ts','shared/Other.ts','shared/Other.tsx']
  assert.equal(inspectPortableModuleNames(src,modulePaths.map(p=>join(src,p))).length,2)
})

test('portable module scanner allows distinct basenames and unrelated module directories', () => {
  const src=resolve('src')
  const modulePaths=['shared/navigation/StudyPageTabs.tsx','shared/navigation/studyPageTabConfig.ts','features/grammar/StudyPageTabs.tsx','shared/navigation/StudyPageTabs.css']
  assert.deepEqual(inspectPortableModuleNames(src,modulePaths.map(p=>join(src,p))),[])
})

test('local CSS imports resolve relative to the stylesheet and ignore package imports or comments', () => {
  const src=resolve('src'), file=join(src,'app','styles.css')
  const css='@import "../shared/library/styles/library.css";\n@import url("./App.css");\n@import "@fontsource/inter/400.css";\n/* @import "./removed.css"; */'
  assert.deepEqual(inspectLocalCssImports(src,file,css,[join(src,'shared','library','styles','library.css'),join(src,'app','App.css')]),[])
})
test('local CSS scanner detects missing dependencies and wrong filename casing', () => {
  const src=resolve('src'), file=join(src,'app','styles.css')
  const css='@import "../shared/library/styles/jlptBadges.css";\n@import url(./app.css);'
  assert.deepEqual(inspectLocalCssImports(src,file,css,[join(src,'app','App.css')]),[
    'app/styles.css -> ../shared/library/styles/jlptBadges.css (missing or case-mismatched stylesheet)',
    'app/styles.css -> ./app.css (missing or case-mismatched stylesheet)'
  ])
})
