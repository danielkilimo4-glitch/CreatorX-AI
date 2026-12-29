import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { readFileSync } from 'node:fs'

/** Writes the service worker with this build's file list, so the app opens offline. */
function serviceWorker(hostEngine: boolean): Plugin {
  return {
    name: 'service-worker',
    generateBundle(_, bundle) {
      for (const name of hostEngine ? ['ffmpeg-core.js', 'ffmpeg-core.wasm'] : [])
        this.emitFile({ type: 'asset', fileName: `ffmpeg/${name}`, source: readFileSync(`node_modules/@ffmpeg/core/dist/umd/${name}`) })
      const files = ['./', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', ...Object.keys(bundle).filter(f => !f.startsWith('ffmpeg/')).map(f => './' + f)]
      const version = Date.now().toString(36)
      const source = readFileSync('src/sw.template.js', 'utf8')
        .replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// Public CDNs, tried in order. Used where the 33 MB engine can't be hosted with the site.
const CDN = ['https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.13.0/dist/umd/', 'https://unpkg.com/@ffmpeg/core@0.13.0/dist/umd/']

export default defineConfig(({ mode, command }) => ({
  base: './',
  plugins: [react(), tailwind(), ...(mode === 'single' ? [viteSingleFile()] : [serviceWorker(mode !== 'lite')])],
  define: { __SINGLE__: mode === 'single', __SUPABASE_URL__: JSON.stringify(process.env.VITE_SUPABASE_URL || 'https://criafyiksodvarggbjbc.supabase.co'), __AI_URL__: JSON.stringify(process.env.VITE_AI_URL || 'https://creatorx-ai-api.onrender.com'), __FFMPEG_BASE__: JSON.stringify(mode === 'single' || mode === 'lite' || command === 'serve' ? CDN : ['./ffmpeg/']) },
  build: mode === 'single' ? { outDir: 'dist-preview', copyPublicDir: false } : mode === 'lite' ? { outDir: 'dist-lite' } : {},
}))
