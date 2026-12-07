// Before the e2e run: start the stand-in Assistant, and sign the staff user in once through the app's own form.
// Tests reuse that session (storageState), so they don't each sign in: GoTrue rate-limits sign-ins, locally too.
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { startAssistant } from './assistant.js'
import { clearForecast, localEnv, seedForecast, STAFF_EMAIL } from './supabase-local.js'

export const STAFF_STATE = 'reports/.auth/staff.json'

/** @param {import('@playwright/test').FullConfig} config */
export default async function globalSetup(config) {
  const env = localEnv()
  const stop = startAssistant()

  const { baseURL } = config.projects.find((p) => p.name.startsWith('a-')).use
  const browser = await chromium.launch()
  const page = await browser.newPage({ locale: 'en-US' }) // the form's English labels, whatever the machine's language
  await page.goto(baseURL)
  await page.getByLabel('Email').fill(STAFF_EMAIL)
  await page.getByLabel('Password').fill(env.TEST_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.locator('bpb-orders-view').waitFor()
  // Keep only Supabase's session: no cached orders or language choice leak into the tests.
  const state = await page.context().storageState()
  state.origins = state.origins.map((o) => ({ ...o, localStorage: o.localStorage.filter((e) => e.name.startsWith('sb-')) }))
  mkdirSync('reports/.auth', { recursive: true })
  writeFileSync(STAFF_STATE, JSON.stringify(state))
  await browser.close()

  const forecastDates = await seedForecast() // docs/specs/forecast: shared, read-only data on the real today
  return async () => {
    stop()
    await clearForecast(forecastDates)
  }
}
