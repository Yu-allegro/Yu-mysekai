import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDataDir = path.resolve(__dirname, '..', 'data');

function devDataProxyPlugin() {
  return {
    name: 'cn-mysekai-dev-data-proxy',
    configureServer(server) {
      server.middlewares.use('/data', (req, res, next) => {
        let rel = '';
        try {
          rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
        } catch {
          res.statusCode = 400;
          res.end('bad request');
          return;
        }
        const fp = path.resolve(rootDataDir, rel);
        if (!fp.startsWith(rootDataDir + path.sep) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
          next();
          return;
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        fs.createReadStream(fp).pipe(res);
      });
    },
  };
}

export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  plugins: [react(), tailwindcss(), devDataProxyPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
