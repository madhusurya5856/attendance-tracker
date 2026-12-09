import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Inline small compiled CSS into index.html during production build
// to eliminate render-blocking stylesheet requests and keep CLS = 0.
function inlineBuildCssPlugin() {
  return {
    name: 'inline-build-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlAsset = bundle['index.html']
      if (!htmlAsset || htmlAsset.type !== 'asset') return

      let html = typeof htmlAsset.source === 'string'
        ? htmlAsset.source
        : new TextDecoder().decode(htmlAsset.source)

      for (const [fileName, asset] of Object.entries(bundle)) {
        if (fileName.endsWith('.css') && asset.type === 'asset') {
          const cssContent = typeof asset.source === 'string'
            ? asset.source
            : new TextDecoder().decode(asset.source)
          const linkRegex = new RegExp(`<link[^>]*href=["']/?${fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`, 'i')
          if (linkRegex.test(html)) {
            html = html.replace(linkRegex, `<style>${cssContent}</style>`)
            // Keep asset in bundle so Vite lazy-chunk __vite__mapDeps CSS preloads return 200 OK instead of 404
          }
        }
      }

      htmlAsset.source = html
    }
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), inlineBuildCssPlugin()],
  server: {
    port: 3000,
    open: true
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('firebase/firestore') || id.includes('@firebase/firestore')) {
              return 'vendor-firestore'
            }
            if (id.includes('firebase/auth') || id.includes('@firebase/auth')) {
              return 'vendor-auth'
            }
            if (id.includes('firebase/messaging') || id.includes('@firebase/messaging')) {
              return 'vendor-messaging'
            }
            if (id.includes('firebase') || id.includes('@firebase')) {
              return 'vendor-firebase-core'
            }
            if (id.includes('lucide-react')) return 'vendor-icons'
            if (id.includes('react-dom') || id.includes('react-router-dom') || id.includes('/react/')) {
              return 'vendor-react'
            }
          }
        }
      }
    }
  }
})
