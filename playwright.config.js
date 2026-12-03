// One e2e suite, run against both spikes (projects a-* and b-*) on a phone-sized Chromium and WebKit.
// Both are served the way GitHub Pages serves them, from _site_e2e/ (see scripts/e2e-site.sh).
import { defineConfig, devices } from '@playwright/test'

const PORT = 4174
const origin = `http://localhost:${PORT}`
const phones = { chromium: devices['Pixel 7'], webkit: devices['iPhone 14'] }
const spikes = {
  a: { demo: '/coco.v2/a/', supabase: '/coco.v2/a/' }, // A reads config.json at run time: the tests stub it
  b: { demo: '/coco.v2/b/', supabase: '/coco.v2/b-mock/' }, // B's config is built in: a second build points at the mock
}

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['json', { outputFile: 'reports/e2e.json' }]],
  use: { trace: 'retain-on-failure', locale: 'en-US', timezoneId: 'Asia/Ho_Chi_Minh' },
  webServer: { command: `node scripts/serve.mjs _site_e2e ${PORT}`, url: `${origin}/coco.v2/`, reuseExistingServer: !process.env.CI },
  projects: Object.entries(spikes).flatMap(([spike, paths]) => Object.entries(phones).map(([browser, device]) => ({
    name: `${spike}-${browser}`,
    use: { ...device, baseURL: origin + paths.demo, spike, supabasePath: paths.supabase },
  }))),
})
