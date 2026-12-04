// Scorecard: measures both spikes the same way and writes _site/scorecard.json for the landing page.
// Usage: node scripts/scorecard.mjs   (after assemble; reads reports/e2e.json if the e2e suite ran)
// Load metrics come from a real Chromium page against the local server (no throttling: compare, don't quote).
import { chromium } from '@playwright/test'
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { clearDay, localEnv, seedDay, STAFF_EMAIL, testDate } from '../e2e/support/supabase-local.js'

const PORT = 4175
const SITE = '_site'
const SERVED = '_site_e2e' // _site with both spikes pointed at Supabase Local (scripts/e2e-site.sh)
const spikes = {
  a: { name: 'A · no build', dir: 'spikes/a-native', src: 'src', tests: 'test', ext: ['.js'], path: '/coco.v2/a/', loadPath: '/coco.v2/a/' },
  b: { name: 'B · Vite + TypeScript', dir: 'spikes/b-vite', src: 'src', tests: 'test', ext: ['.ts'], path: '/coco.v2/b/', loadPath: '/coco.v2/b-local/' },
}

const files = (dir, ext) => !existsSync(dir) ? [] : readdirSync(dir, { recursive: true })
  .map((f) => join(dir, String(f))).filter((f) => statSync(f).isFile() && ext.includes(extname(f)))
const lines = (list) => list.reduce((n, f) => n + readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).length, 0)
const gz = (buf) => gzipSync(buf, { level: 9 }).length
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

/**
 * Sign in once on Supabase Local, then load a seeded day signed in and record the JS it fetches before its orders
 * show: until the first order row is on screen (the stats read 0 while the skeleton shows). Each run starts from a
 * fresh context with only the session, so no run reads orders cached by the one before.
 */
async function measureLoad(browser, path) {
  const viewport = { viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Ho_Chi_Minh', locale: 'en-US' }
  const day = testDate()
  await seedDay(day)
  const url = `http://localhost:${PORT}${path}#/?date=${day}`
  const firstRow = (page) => page.locator('.slide > .row').first().waitFor()
  try {
    const signIn = await browser.newContext(viewport)
    const first = await signIn.newPage()
    await first.goto(url)
    await first.getByLabel('Email').fill(STAFF_EMAIL)
    await first.getByLabel('Password').fill(localEnv().TEST_PASSWORD)
    await first.getByRole('button', { name: 'Sign in' }).click()
    await firstRow(first)
    const state = await signIn.storageState()
    state.origins = state.origins.map((o) => ({ ...o, localStorage: o.localStorage.filter((e) => e.name.startsWith('sb-')) }))
    await signIn.close()

    const runs = []
    for (let i = 0; i < 5; i++) {
      const context = await browser.newContext({ ...viewport, storageState: state })
      const page = await context.newPage()
      const js = new Set()
      page.on('response', (r) => {
        if (r.url().startsWith(`http://localhost:${PORT}`) && /javascript/.test(r.headers()['content-type'] ?? '')) js.add(new URL(r.url()).pathname)
      })
      const t0 = Date.now()
      await page.goto(url)
      await firstRow(page)
      runs.push({ ms: Date.now() - t0, js: [...js] })
      await context.close()
    }
    return summarize(runs)
  } finally {
    await clearDay(day)
  }
}

function summarize(runs) {
  const js = runs[0].js
  const bytes = js.map((p) => readFileSync(join(SERVED, p.replace(/^\/coco\.v2\//, ''))))
  return {
    firstOrdersMs: median(runs.map((r) => r.ms)),
    jsRequests: js.length,
    jsKB: +(bytes.reduce((n, b) => n + b.length, 0) / 1024).toFixed(1),
    jsGzipKB: +(bytes.reduce((n, b) => n + gz(b), 0) / 1024).toFixed(1),
  }
}

/** The Supabase client, part of each spike's start-up JS above. */
function supabaseKB(key) {
  const f = key === 'a' ? join(SERVED, 'a/vendor/supabase.js')
    : files(join(SERVED, 'b-local/assets'), ['.js']).find((p) => p.includes('supabase'))
  return f ? +(gz(readFileSync(f)) / 1024).toFixed(1) : null
}

function unitTests(key) {
  const s = spikes[key]
  try {
    const out = key === 'a'
      ? execFileSync('node', ['--test', ...files(join(s.dir, s.tests), ['.js']).filter((f) => f.endsWith('.test.js'))], { encoding: 'utf8' })
      : execFileSync('npx', ['vitest', 'run', '--reporter=json', '--outputFile=../../reports/vitest.json'], { cwd: s.dir, encoding: 'utf8' })
    if (key === 'a') {
      const n = (k) => Number(out.match(new RegExp(`^ℹ ${k} (\\d+)`, 'm'))?.[1] ?? 0)
      return { passed: n('pass'), failed: n('fail') }
    }
    const r = JSON.parse(readFileSync('reports/vitest.json', 'utf8'))
    return { passed: r.numPassedTests, failed: r.numFailedTests }
  } catch (e) { return { passed: 0, failed: -1, error: String(e.message).split('\n')[0] } }
}

/** e2e results per spike from Playwright's JSON report (projects are named a-chromium, b-webkit, ...). */
function e2e() {
  const file = 'reports/e2e.json'
  if (!existsSync(file)) return {}
  const report = JSON.parse(readFileSync(file, 'utf8'))
  const out = {}
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) for (const t of spec.tests) {
      const key = t.projectName.split('-')[0]
      const browser = t.projectName.split('-')[1]
      out[key] ??= { passed: 0, failed: 0, browsers: new Set() }
      out[key].browsers.add(browser)
      if (t.status === 'expected' || t.status === 'flaky') out[key].passed++
      else out[key].failed++
    }
    for (const s of suite.suites ?? []) walk(s)
  }
  for (const s of report.suites) walk(s)
  for (const k of Object.keys(out)) out[k].browsers = [...out[k].browsers]
  return out
}

/** Packages a developer must install to work on the spike (from its lockfile). */
function toolchain(key) {
  const lock = join(spikes[key].dir, 'package-lock.json')
  if (!existsSync(lock)) return { packages: 0, buildStep: false }
  const pkgs = Object.keys(JSON.parse(readFileSync(lock, 'utf8')).packages ?? {}).filter((p) => p.startsWith('node_modules/'))
  return { packages: pkgs.length, buildStep: true }
}

execFileSync('sh', ['scripts/e2e-site.sh'], { stdio: 'inherit' }) // fresh from the current sources
const server = spawn('node', ['scripts/serve.mjs', SERVED, String(PORT)], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 400))
const browser = await chromium.launch()
const e2eResults = e2e()
const result = { generatedAt: new Date().toISOString(), commit: process.env.GITHUB_SHA?.slice(0, 7) ?? null, spikes: {} }
try {
  for (const [key, s] of Object.entries(spikes)) {
    const src = files(join(s.dir, s.src), s.ext)
    result.spikes[key] = {
      name: s.name,
      path: s.path,
      load: await measureLoad(browser, s.loadPath),
      supabaseGzipKB: supabaseKB(key),
      source: { files: src.length, lines: lines(src), uiLines: lines(src.filter((f) => f.includes('/ui/'))) },
      testLines: lines(files(join(s.dir, s.tests), s.ext)),
      unit: unitTests(key),
      e2e: e2eResults[key] ?? null,
      toolchain: toolchain(key),
    }
  }
} finally {
  await browser.close()
  server.kill()
}
mkdirSync(SITE, { recursive: true })
writeFileSync(join(SITE, 'scorecard.json'), JSON.stringify(result, null, 2) + '\n')
console.log(JSON.stringify(result, null, 2))
