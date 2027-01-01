import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Excel is dynamically imported. Discover its dependency during startup so
  // the first upload cannot trigger a late optimizer restart.
  optimizeDeps: { include: ['xlsx'] },
  build: {
    // The manifest supports repeatable production bundle audits.
    manifest: true,
  },
  css: {
    postcss: {
      plugins: [{
        postcssPlugin: 'study-font-woff2-only',
        Declaration(declaration) {
          if (declaration.prop !== 'src' || declaration.parent?.type !== 'atrule' ||
              declaration.parent.name !== 'font-face') return
          // Keep every Fontsource subset and weight. Modern Vite browsers
          // support WOFF2, so the identical legacy WOFF fallback is redundant.
          const sources = declaration.value
          if (!/url\([^)]*(?:inter|noto-sans-jp)-[^)]*\.woff2[^)]*\)\s*format\(['"]woff2['"]\)/i.test(sources)) return
          declaration.value = sources.replace(/,\s*url\([^)]*(?:inter|noto-sans-jp)-[^)]*\.woff[^)]*\)\s*format\(['"]woff['"]\)/gi, '')
        },
      }],
    },
  },
})
