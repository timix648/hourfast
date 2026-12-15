import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development, everything the browser asks for under /api, /wallet and /lsp goes to the live backend,
// so the app talks to it from its own address, exactly as it will once it is served from there.
const LIVE = process.env.HOURFAST_API || 'https://hourfast.144-91-116-230.sslip.io';
const to = { target: LIVE, changeOrigin: true, secure: true };

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: true, proxy: { '/api': to, '/wallet': to, '/lsp': { ...to, ws: true } } },
  preview: { port: 4173, host: true, proxy: { '/api': to, '/wallet': to, '/lsp': { ...to, ws: true } } },
  build: { outDir: 'dist', sourcemap: false },
});
