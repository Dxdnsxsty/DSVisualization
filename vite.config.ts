import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base 使用相对路径，配合 hash 路由可直接部署到 GitHub Pages 项目页
export default defineConfig({
  base: './',
  plugins: [react(), {
    name: 'serve-fresh-source',
    apply: 'serve',
    configureServer(server) {
      // A 304 cannot recover a missing browser cache entry. Keep dependency caching intact.
      server.middlewares.use((req, _res, next) => {
        if (req.url?.startsWith('/src/')) {
          delete req.headers['if-none-match'];
          delete req.headers['if-modified-since'];
        }
        next();
      });
    },
  }],
  server: { port: 37861, host: '127.0.0.1', strictPort: true },
});
