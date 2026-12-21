import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative base ensures builds work on GitHub Pages subpaths and root domains.
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
