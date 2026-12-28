import { defineConfig } from 'vite';
import { offline } from './tools/offline.ts';

export default defineConfig({
  base: './',
  plugins: [offline()],
  server: { host: true, port: 5173, strictPort: true, hmr: false, allowedHosts: true },
  preview: { host: true, port: 4173, strictPort: true, allowedHosts: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('@dimforge')) return 'physics';
          if (id.includes('posthog-js') || id.includes('@posthog/')) return 'analytics';
          if (id.includes('node_modules')) return 'vendor';
        },
      },
    },
  },
});
