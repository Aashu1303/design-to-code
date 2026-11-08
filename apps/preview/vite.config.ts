import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The live-compile plugin is added by `dac preview` (packages/cli), which
// `pnpm dev` runs: workspace sources are TypeScript that Vite's config loader
// can't import, but the CLI loads them through tsx.
export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist/app' },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
});
