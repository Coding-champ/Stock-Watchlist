import { transformWithOxc } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

function transformJsxInJs() {
  return {
    name: 'transform-jsx-in-js',
    enforce: 'pre',
    async transform(code, id) {
      const file = id.split('?')[0].replaceAll('\\', '/');
      if (!file.includes('/src/') || !file.endsWith('.js')) return null;
      return transformWithOxc(code, id, { lang: 'jsx' });
    },
  };
}

export default defineConfig({
  envPrefix: ['VITE_', 'REACT_APP_'],
  plugins: [react(), transformJsxInJs()],
  server: {
    open: true,
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET || process.env.REACT_APP_API_TARGET || 'http://localhost:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  build: {
    outDir: 'build',
    emptyOutDir: true,
  },
  optimizeDeps: {
    rolldownOptions: {
      moduleTypes: {
        '.js': 'jsx',
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
    globals: true,
  },
});
