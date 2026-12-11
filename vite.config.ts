import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths so the build works on GitHub Pages and in PR-preview subfolders.
  base: './',
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
