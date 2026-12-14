import { defineConfig } from 'vitest/config';

export default defineConfig({
  // relative paths, so the site works at / locally and at /Pyram3Ds/ on GitHub Pages
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30000,
  },
});
