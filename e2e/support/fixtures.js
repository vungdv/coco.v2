// Shared fixtures: which spike is under test, and a page that fails the test on any uncaught error.
import { test as base, expect } from '@playwright/test'

export const test = base.extend({
  spike: ['a', { option: true }],
  supabasePath: ['/coco.v2/a/', { option: true }],
  errors: async ({ page }, use) => {
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    await use(errors)
  },
})
export { expect }

/** Checked widths (specs/app-shell design, Tuning Values): Smallest_Phone first, then iPhone, large iPhone, tablet, desktop. */
export const CHECKED_WIDTHS = [360, 390, 430, 768, 1280]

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
