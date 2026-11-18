/// <reference types="vitest/config" />
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react()],
    resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
    server: {
      // Same origin as in production (Caddy): the browser only ever calls /portal/*,
      // so the session cookie (Path=/portal, SameSite=Strict) works and there is no CORS.
      proxy: {
        '/portal': { target: env.VITE_API_PROXY_TARGET ?? 'http://localhost:3010', changeOrigin: false },
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['src/test/setup.ts'],
      css: false,
    },
  };
});
