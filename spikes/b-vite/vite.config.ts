import { defineConfig } from 'vitest/config'

// GitHub Pages serves spike B under /coco.v2/b/. VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are read at build time.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/coco.v2/b/',
  build: { target: 'es2022' },
  test: { environment: 'node', setupFiles: ['test/setup.ts'] },
})
