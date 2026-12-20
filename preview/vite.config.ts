// Screenshot preview only: serves preview.html with the Marketplace server calls swapped for sample data.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const here = path.dirname(fileURLToPath(import.meta.url));
const REAL = path.resolve(here, '../src/lib/marketApi.ts');
const MOCK = path.resolve(here, 'mockMarketApi.ts');

function mockMarket(): Plugin {
  return {
    name: 'mock-market',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || importer.startsWith(MOCK) || !/marketApi$/.test(source)) return null;
      const r = await this.resolve(source, importer, { ...options, skipSelf: true });
      return r && r.id === REAL ? MOCK : null;
    },
  };
}

export default defineConfig({
  root: path.resolve(here, '..'),
  plugins: [mockMarket(), react()],
  server: { port: 5199, strictPort: true },
  preview: { port: 5199, strictPort: true },
  build: { rollupOptions: { input: path.resolve(here, '../preview.html') } },
});
