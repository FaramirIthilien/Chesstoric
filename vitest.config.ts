import { defineConfig } from 'vitest/config';

// Tests unitarios de core/. Los tests e2e (Playwright) viven en e2e/ y no los corre Vitest.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/core/**/*.ts'],
      reporter: ['text', 'html'],
      reportsDirectory: 'coverage',
    },
  },
});
