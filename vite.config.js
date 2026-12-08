import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // xfwd forwards the browser's original Host, so the API's same-origin (CSRF) check passes in dev.
    proxy: { '/api': { target: 'http://localhost:3000', xfwd: true } },
  },
  build: { outDir: 'dist', sourcemap: false },
});
