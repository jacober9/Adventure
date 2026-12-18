import { defineConfig } from 'vite';

const API = process.env.WITCH_API ?? 'http://localhost:3001';

export default defineConfig({
  server: {
    proxy: {
      '/api': {
        target: API,
        changeOrigin: true,
      },
    },
  },
  preview: {
    proxy: {
      '/api': {
        target: API,
        changeOrigin: true,
      },
    },
  },
});
