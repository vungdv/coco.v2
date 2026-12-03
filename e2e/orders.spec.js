// specs/orders, demo mode: the day's list, delivering, moving between days, and other tabs keeping up.
import { expect, row, stats, test } from './support/fixtures.js'

test.describe('orders (demo mode)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('./?demo')
    await expect(stats(page).first()).toHaveText('3/3')
  })

  test('Given the day, Then open orders come first by time and the cancelled one is last (R2.2)', async ({ page }) => {
    await expect(page.locator('.slide > .row .n')).toHaveText(['Honey', 'Chị Lan', 'Anh Minh', 'Cô Hạnh'])
    await expect(row(page, 'Cô Hạnh')).toHaveClass(/cancelled/)
    await expect(row(page, 'Cô Hạnh').getByRole('checkbox')).toBeDisabled()
  })

  test('Given an open order, When it is ticked, Then the counts drop and it moves below the open ones; unticked, Then it is back (S8, S9)', async ({ page }) => {
    await page.getByRole('checkbox', { name: 'Mark Honey delivered' }).check()
    await expect(stats(page).first()).toHaveText('2/3')
    await expect(stats(page).nth(1)).toHaveText('10/15')
    await expect(page.locator('.slide > .row .n')).toHaveText(['Chị Lan', 'Anh Minh', 'Honey', 'Cô Hạnh'])
    await page.getByRole('checkbox', { name: 'Mark Honey delivered' }).uncheck()
    await expect(stats(page).first()).toHaveText('3/3')
  })

  test('Given today, When Next day then Back to today, Then the URL and list follow the date (R1)', async ({ page }) => {
    const today = new URL(page.url()).hash
    await page.getByRole('button', { name: 'Next day' }).click()
    await expect(page).toHaveURL(/#\/\?date=\d{4}-\d{2}-\d{2}/)
    expect(new URL(page.url()).hash).not.toBe(today)
    await page.getByRole('button', { name: '← Back to today' }).click()
    await expect(page.getByText('Today', { exact: true })).toBeVisible()
  })

  test('Given two tabs, When one delivers an order, Then the other updates without a reload (R5)', async ({ page, context }) => {
    const other = await context.newPage()
    await other.goto(page.url())
    await expect(stats(other).first()).toHaveText('3/3')
    await page.getByRole('checkbox', { name: 'Mark Chị Lan delivered' }).check()
    await expect(stats(other).first()).toHaveText('2/3')
  })
})
