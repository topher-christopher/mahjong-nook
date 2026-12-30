import { existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const base = process.env.BASE_PATH ?? '/'

/** Lists the tile artwork that exists, so missing faces show a labeled placeholder instead of a broken image. */
function tileArt(): Plugin {
  const id = 'virtual:tile-art'
  const dir = resolve(__dirname, 'public/assets/tiles')
  // The first set sits in the folder itself; every other design has a folder of its own.
  const list = () => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? readdirSync(resolve(dir, f.name)).filter((x) => x.endsWith('.webp')).map((x) => `${f.name}/${x}`) : f.name.endsWith('.png') ? [f.name] : [])) : [])
  return {
    name: 'tile-art',
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    load: (loaded) => (loaded === `\0${id}` ? `export default ${JSON.stringify(list())}` : undefined),
    configureServer(server) {
      const refresh = (file: string) => {
        if (!file.startsWith(dir)) return
        const mod = server.moduleGraph.getModuleById(`\0${id}`)
        if (mod) server.moduleGraph.invalidateModule(mod)
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.on('add', refresh).on('unlink', refresh)
    },
  }
}

export default defineConfig({
  base,
  build: { assetsDir: 'bundle' },
  plugins: [
    react(), tileArt(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: false, // one manifest per coach lives in public/, see src/platform/appIcon.ts
      // Manifests stay out of the offline copy: a saved one makes phones install the previous icon after an update.
      workbox: { globPatterns: ['**/*.{js,css,html,png,webp,woff2}'], maximumFileSizeToCacheInBytes: 4 * 1024 * 1024, navigateFallback: `${base}index.html`, cleanupOutdatedCaches: true },
    }),
  ],
})
