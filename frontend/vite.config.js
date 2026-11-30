import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // Forward API calls to the backend so the browser stays on one origin.
    proxy: { '/api': 'http://localhost:3000' },
  },
  test: {
    environment: 'jsdom',
    // npm run test:coverage: below 80 % the command (and the CI) fails.
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      // main.jsx only mounts the app in the browser.
      exclude: ['src/main.jsx'],
      reporter: ['text', 'html'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
