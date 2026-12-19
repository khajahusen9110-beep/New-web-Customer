// Screenshot preview only: serves preview.html with the repository swapped for sample data.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, '../src/lib/repository.ts');
const MOCK = path.resolve(here, 'mockRepository.ts');

function mockRepository(): Plugin {
  return {
    name: 'mock-repository',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || importer.startsWith(MOCK) || !/repository$/.test(source)) return null;
      const r = await this.resolve(source, importer, { ...options, skipSelf: true });
      return r && r.id === REPO ? MOCK : null;
    },
  };
}

export default defineConfig({
  root: path.resolve(here, '..'),
  plugins: [mockRepository(), react()],
  server: { port: 5199, strictPort: true },
  preview: { port: 5199, strictPort: true },
  build: { rollupOptions: { input: path.resolve(here, '../preview.html') } },
});
