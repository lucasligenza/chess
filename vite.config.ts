import { defineConfig } from 'vite'

// Relative base so the build works from any folder, including a static file host.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
})
