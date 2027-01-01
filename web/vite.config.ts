import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Общий с сервером код лежит в api/src, его адреса описаны в tsconfig.json.
  resolve: { tsconfigPaths: true },
  // По списку files.json service-worker.js сохраняет сайт для работы без сети.
  build: { chunkSizeWarningLimit: 650, manifest: 'files.json' },
  server: {
    // Без changeOrigin сервер видит настоящий адрес страницы и может его проверить.
    proxy: { '/api': { target: 'http://127.0.0.1:3000', changeOrigin: false } },
  },
  test: { environment: 'happy-dom', globals: true, css: false },
});
