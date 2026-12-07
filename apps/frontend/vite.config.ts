import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// No compose de dev vem de apps/frontend/.env (http://backend:8080); fora dele, backend local.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:8080';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/auth': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/billing': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/admin': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/ranking': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/mining': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
});
