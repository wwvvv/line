import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: ['web', 'localhost', '127.0.0.1'],
    watch: { usePolling: true, interval: 250 },
    headers: { 'X-Content-Type-Options': 'nosniff' },
  },
  preview: { host: '0.0.0.0', port: 4173, strictPort: true, allowedHosts: ['preview', 'localhost', '127.0.0.1'] },
});
