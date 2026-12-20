import { defineConfig } from 'vite';

// base: './' — сборка работает и из корня домена, и из подпапки (например, GitHub Pages).
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
    // Three.js весит ~550 КБ до сжатия (~140 КБ gzip) — это ожидаемо и укладывается в бюджет (init.md §13).
    chunkSizeWarningLimit: 800,
  },
});
