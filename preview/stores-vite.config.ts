// Screenshot preview only: serves preview-stores.html (the Stores v2 pieces with sample data).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const here = path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root: path.resolve(here, '..'),
  plugins: [react()],
  preview: { port: 5199, strictPort: true },
  build: { rollupOptions: { input: path.resolve(here, '../preview-stores.html') } },
});
