import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Emite dist/sw-assets.json con todos los chunks JS/CSS e íconos generados
 * para que el Service Worker precachee todos los módulos diferidos offline.
 */
function serenoSwPrecachePlugin(): Plugin {
  return {
    name: 'sereno-sw-precache-manifest',
    apply: 'build',
    writeBundle(options, bundle) {
      const outDir = options.dir ? path.resolve(options.dir) : path.resolve(__dirname, 'dist');
      const staticAssets = [
        '/',
        '/index.html',
        '/manifest.webmanifest',
        '/favicon.svg',
        '/icons/icon-192.png',
        '/icons/icon-512.png',
        '/icons/icon-maskable-512.png',
        '/icons/apple-touch-icon.png',
      ];
      const bundleAssets = Object.keys(bundle)
        .filter((file) => /\.(js|css|html)$/i.test(file) && !file.endsWith('sw.js'))
        .map((file) => `/${file.replace(/^\/+/, '')}`);

      const assets = Array.from(new Set([...staticAssets, ...bundleAssets]));
      const payload = {
        version: `sereno-${Date.now()}`,
        assets,
      };
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(path.join(outDir, 'sw-assets.json'), JSON.stringify(payload, null, 2));
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serenoSwPrecachePlugin()],
  resolve: {
    alias: {
      '@sereno/core': path.resolve(__dirname, '../core/src/index.ts'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/xlsx')) return 'vendor-xlsx';
          if (id.includes('node_modules/lucide-react')) return 'vendor-icons';
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    env: {
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: '',
    },
  },
});
