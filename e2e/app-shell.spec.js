// specs/app-shell, demo mode: the page starts, speaks both languages and fits a phone.
import { CHECKED_WIDTHS, expect, stats, test } from './support/fixtures.js'

test.describe('app-shell (demo mode)', () => {
  test('Given no Supabase is configured, When the page opens, Then the demo orders show with no errors (R1)', async ({ page, errors }) => {
    await page.goto('./?demo')
    await expect(page.getByText('Showing demo data')).toBeVisible()
    await expect(stats(page).first()).toHaveText('3/3')
    await expect(stats(page).nth(1)).toHaveText('15/15')
    expect(errors).toEqual([])
  })

  test('Given English, When VI is chosen, Then labels switch and the choice survives a reload (R2)', async ({ page }) => {
    await page.goto('./?demo')
    await page.getByRole('button', { name: 'VI', exact: true }).click()
    await expect(page.getByText('Đang hiển thị dữ liệu mẫu')).toBeVisible()
    await expect(page.getByRole('button', { name: 'VI', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await page.reload()
    await expect(page.getByText('Đang hiển thị dữ liệu mẫu')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
  })

  test('Given #/health, Then the health line says demo mode (R4)', async ({ page }) => {
    await page.goto('./?demo#/health')
    await expect(page.locator('.health')).toHaveText('Demo mode (no Supabase configured)')
  })

  test('Given each checked width from the Smallest_Phone to a desktop, Then nothing scrolls sideways (R3.1, R3.2)', async ({ page }) => {
    for (const width of CHECKED_WIDTHS) {
      // Size first, then render: layout measured on first render must fit too
      await page.setViewportSize({ width, height: 844 })
      await page.goto('./?demo')
      await expect(stats(page).first()).toHaveText('3/3')
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width} px`).toBeLessThanOrEqual(width)
    }
  })
})
