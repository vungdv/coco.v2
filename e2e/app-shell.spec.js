// docs/specs/app-shell, against Supabase Local: the page starts, speaks both languages, fits a phone, and says when it
// has no Supabase to talk to.
import { CHECKED_WIDTHS, dayURL, expect, openApp, stats, test } from './support/fixtures.js'
import { localEnv } from './support/supabase-local.js'

test.describe('app-shell', () => {
  test('Given Supabase is configured and staff are signed in, When the page opens, Then the day\'s orders show with no errors (R1.1)', async ({ page, day, errors }) => {
    await openApp(page, day)
    await expect(stats(page).nth(1)).toHaveText('15/15')
    await expect(page.getByText('Connected', { exact: true })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('Given no Supabase address or key, Then the page says it is not configured and calls no Supabase (R1.2)', async ({ page, spike }) => {
    test.skip(spike === 'b', "B's config is built in, and its unconfigured build is not served to the tests")
    const calls = []
    page.on('request', (r) => { if (r.url().startsWith(localEnv().SUPABASE_URL)) calls.push(r.url()) })
    await page.route('**/config.json', (route) => route.fulfill({ contentType: 'application/json', body: '{}' }))
    await page.goto('./')
    await expect(page.getByText('This app is not configured: Supabase address or key missing.')).toBeVisible()
    expect(calls).toEqual([])
  })

  test('Given English, When VI is chosen, Then labels switch and the choice survives a reload (R2)', async ({ page, day }) => {
    await openApp(page, day)
    await page.getByRole('button', { name: 'VI', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Đăng xuất' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'VI', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await page.reload()
    await expect(page.getByRole('button', { name: 'Đăng xuất' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
  })

  test('Given #/health, Then the health line says Supabase answers (R4)', async ({ page }) => {
    await page.goto('./#/health')
    await expect(page.locator('.health')).toHaveText('Supabase connected')
  })

  test('Given each checked width from the Smallest_Phone to a desktop, Then nothing scrolls sideways (Q-UX-1)', async ({ page, day }) => {
    for (const width of CHECKED_WIDTHS) {
      // Size first, then render: layout measured on first render must fit too
      await page.setViewportSize({ width, height: 844 })
      await page.goto('about:blank') // a new document each time: the same URL with a hash would not reload
      await page.goto(dayURL(day))
      await expect(stats(page).first()).toHaveText('3/3')
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width} px`).toBeLessThanOrEqual(width)
    }
  })
})
