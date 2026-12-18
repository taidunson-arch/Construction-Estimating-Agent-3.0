import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

/**
 * Build of the estimating agent as a self-contained Claude artifact: no API
 * server, relative asset URLs, and the in-page API layer under src/artifact.
 * Output: dist/artifact (publish artifact.html as index.html).
 */
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  publicDir: path.resolve(import.meta.dirname, 'artifact/public'),
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@workspace/db': path.resolve(import.meta.dirname, 'src/stubs/workspace-db.ts'),
    },
    dedupe: ['react', 'react-dom'],
  },
  define: {
    // The deterministic engines never touch process.env, but keep any stray
    // reference from throwing in the browser.
    'process.env': '{}',
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist/artifact'),
    emptyOutDir: true,
    rollupOptions: { input: path.resolve(import.meta.dirname, 'artifact.html') },
    chunkSizeWarningLimit: 2500,
  },
  server: { port: Number(process.env.PORT ?? 19181), host: '0.0.0.0', allowedHosts: true },
});
