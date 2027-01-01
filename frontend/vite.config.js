import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The browser only talks to the website. Vite passes /api calls on to Django.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8000' } },
  preview: { port: 4173, proxy: { '/api': 'http://127.0.0.1:8000' } },
});
