import { defineConfig } from 'vite';

// Relative base so the build works from GitHub Pages project sub-paths.
export default defineConfig({
  base: './',
  server: { port: 5199 },
  preview: { port: 5199 },
});
