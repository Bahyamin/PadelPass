import { defineConfig } from 'vitest/config';

// Tests never touch the development database: they use their own one.
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://padelpass:padelpass@localhost:5433/padelpass_test';

export default defineConfig({
  test: {
    env: { DATABASE_URL: TEST_DATABASE_URL, JWT_SECRET: 'test-only-secret' },
    globalSetup: './tests/globalSetup.js',
    // Test files share one database, so they run one after the other.
    fileParallelism: false,
    // npm run test:coverage: below 80 % the command (and the CI) fails.
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      // server.js only starts the app; the tests use app.js.
      exclude: ['src/server.js'],
      reporter: ['text', 'html'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
