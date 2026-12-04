// Shared fixtures: which spike is under test, a delivery date of the test's own on Supabase Local with coco's
// sample orders, and a page that fails the test on any uncaught error. Pages start signed in as staff
// (global-setup.js); a test of sign-in itself uses `test.use(SIGNED_OUT)`.
import { test as base, expect } from '@playwright/test'
import { clearDay, localEnv, seedDay, STAFF_EMAIL, testDate } from './supabase-local.js'

export const SIGNED_OUT = { storageState: { cookies: [], origins: [] } }

export const test = base.extend({
  spike: ['a', { option: true }],
  /** This test's delivery date, seeded with the sample day (3 open orders of 3, 15 portions); deleted afterwards. */
  day: async ({}, use) => {
    const date = testDate()
    await seedDay(date)
    await use(date)
    await clearDay(date)
  },
  errors: async ({ page }, use) => {
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    await use(errors)
  },
})
export { expect }

/** Checked widths (docs/specs/app-shell design, Tuning Values): Smallest_Phone first, then iPhone, large iPhone, tablet, desktop. */
export const CHECKED_WIDTHS = [360, 390, 430, 768, 1280]

/** The sign-in form (auth R1), filled in as the staff user unless told otherwise. */
export async function signIn(page, { email = STAFF_EMAIL, password = localEnv().TEST_PASSWORD } = {}) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

/** The page's URL for a delivery date (orders R1: the date lives in the hash). */
export const dayURL = (date) => `./#/?date=${date}`

/** Open the app on `date`, already signed in, and wait for its orders (the sample day: 3 open of 3). */
export async function openApp(page, date) {
  await page.goto(dayURL(date))
  await expect(stats(page).first()).toHaveText('3/3')
}

/** Rows of the orders table, by customer name. */
export const row = (page, name) => page.locator('.slide > .row', { has: page.locator('.n', { hasText: name }) })
/** The row's slide (row + tray), by customer name. */
export const slide = (page, name) => page.locator('.slide', { has: page.locator('.n', { hasText: name }) })
/** The keyboard way in (row-commands R1.8): the button only shows on focus, so focus it and press Enter. */
export async function openCommands(page, name) {
  const b = page.getByRole('button', { name: `Commands for ${name}` })
  await b.focus()
  await b.press('Enter')
  await settled(page, name)
}
/** Wait for the row's slide animation to end, as a person would before tapping a tray button. */
export const settled = (page, name) =>
  page.locator('.slide > .row', { has: page.locator('.n', { hasText: name }) })
    .evaluate((r) => Promise.all(r.getAnimations().map((a) => a.finished)))
export const stats = (page) => page.locator('.stats dd')
/** The row result bar (row-commands R5), which walk-in and order-notes report to as well. */
export const rowResults = (page) => page.locator('bpb-row-results .results')
