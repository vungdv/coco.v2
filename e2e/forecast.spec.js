// docs/specs/forecast, against Supabase Local. The forecast is about the real today, so these tests read the data that
// global setup seeded on today and the same weekday 1–4 weeks back (seedForecast), and never change it.
import { minuteOfDay, COOK_MORE_DEADLINE } from '../spikes/a-native/src/forecast/domain/forecast.js'
import { dayURL, expect, stats, test } from './support/fixtures.js'
import { forecastDates, localEnv } from './support/supabase-local.js'

const TRACEPARENT = /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/
const panel = (page) => page.locator('bpb-forecast')
const weekday = (date) => new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'Asia/Ho_Chi_Minh' })
  .format(new Date(`${date}T12:00:00+07:00`))

/** Today, with its one seeded order (12 portions) on screen. */
async function openToday(page) {
  await page.goto('./')
  await expect(stats(page).nth(1)).toHaveText('12/12')
}

test.describe('forecast (today, seeded history)', () => {
  test('Given 4 past same weekdays and 12 ordered, Then the Estimate is ~21 with its basis and a chart (R1.1, R1.3, R1.4, R7.1, R7.7)', async ({ page }) => {
    const [today] = forecastDates()
    await openToday(page)
    const fc = panel(page)
    await expect(fc.locator('.fc-est')).toHaveText('~21')
    await expect(fc.locator('.fc-sofar')).toHaveText('12 ordered so far')
    await expect(fc.locator('.fc-basis')).toHaveText(`Based on the last 4 ${weekday(today)}s`)
    await expect(fc.getByRole('img')).toHaveAttribute('aria-label', /12 now, about 21 by the end/)
    await expect(fc.locator('.lg-actual')).toHaveText('Ordered today')
    await expect(fc.locator('.lg-forecast')).toHaveText('Forecast')
  })

  test('When the chef sets fewer portions than the Estimate, Then running short with the advice for the time of day, a Toast, and the prepared line (R3.2, R3.4, R4.1, R4.2, R4.6, R7.4)', async ({ page }) => {
    await openToday(page)
    const fc = panel(page)
    await fc.getByRole('button', { name: 'Set prepared' }).click()
    const sheet = page.getByRole('dialog', { name: 'Portions prepared today' })
    await expect(sheet.getByRole('spinbutton')).toHaveValue('21') // R3.2: starts at the Estimate
    await sheet.getByRole('spinbutton').fill('15')
    await sheet.getByRole('button', { name: 'Save' }).click()
    await expect(sheet).toBeHidden()
    const advice = fc.getByRole('status').filter({ hasText: 'Running short' })
    const cookMore = minuteOfDay(new Date()) < COOK_MORE_DEADLINE
    await expect(advice).toContainText(cookMore ? "There's still time to cook more" : 'Tell customers that portions may run out')
    await expect(advice).toContainText('About 6 portions may be missing')
    await expect(page.locator('bpb-toast .toast')).toHaveText(cookMore
      ? 'Portions may run short: cook more or change the menu' : 'Portions may run out: tell customers')
    await expect(fc.getByRole('button', { name: 'Prepared 15' })).toBeVisible()
    await expect(fc.locator('.lg-prep')).toBeVisible()
  })

  test('When the chef sets fewer portions than are already ordered, Then the advice says all are ordered, above what to do (R4.5)', async ({ page }) => {
    await openToday(page)
    const fc = panel(page)
    await fc.getByRole('button', { name: 'Set prepared' }).click()
    const sheet = page.getByRole('dialog', { name: 'Portions prepared today' })
    await sheet.getByRole('spinbutton').fill('10')
    await sheet.getByRole('button', { name: 'Save' }).click()
    const advice = fc.getByRole('status').filter({ hasText: 'All prepared portions are ordered' })
    await expect(advice).toContainText('About 11 portions may be missing')
  })

  test('When the chef sets more portions than the Estimate, Then portions to spare (R4.3)', async ({ page }) => {
    await openToday(page)
    const fc = panel(page)
    await fc.getByRole('button', { name: 'Set prepared' }).click()
    const sheet = page.getByRole('dialog', { name: 'Portions prepared today' })
    await sheet.getByRole('spinbutton').fill('30')
    await sheet.getByRole('button', { name: 'Save' }).click()
    await expect(fc.getByRole('status').filter({ hasText: 'Portions to spare' })).toContainText('About 9 portions may be left')
  })

  test('When the chef moves to tomorrow, Then no forecast shows (R1.2)', async ({ page }) => {
    await openToday(page)
    await expect(panel(page).locator('.fc-est')).toBeVisible()
    await page.getByRole('button', { name: 'Next day' }).click()
    await expect(panel(page)).toBeHidden()
  })
})

test.describe('forecast (a past day)', () => {
  test('Given the same weekday last week, When the chef opens it, Then the review shows how it ended and a row per Review_Time (R6.1, R6.2, R6.5, R7.6)', async ({ page }) => {
    const [, lastWeek] = forecastDates()
    await page.goto(dayURL(lastWeek))
    await expect(stats(page).nth(1)).toHaveText('16/16')
    const fc = panel(page)
    await expect(fc.locator('.fc-eyebrow')).toHaveText('How the forecast did')
    await expect(fc.locator('.fc-ended')).toHaveText('Ended at 16 portions')
    await expect(fc.locator('.fc-rows li')).toHaveCount(3)
    await expect(fc.locator('.fc-rows li').nth(1)).toContainText('9:30')
    await expect(fc.locator('.fc-foot')).toContainText('Recomputed from the orders as they are now.')
    await expect(fc.locator('.lg-forecast')).toHaveText('Forecast at 9:30')
  })

  test('The history request selects only portions and times of the day\'s orders that are not deleted, with a traceparent (Contracts, Q-SEC-6)', async ({ page }) => {
    const [, lastWeek, twoWeeks] = forecastDates()
    const sent = []
    page.on('request', (r) => { if (r.url().startsWith(localEnv().SUPABASE_URL)) sent.push(r) })
    await page.goto(dayURL(lastWeek))
    await expect(panel(page).locator('.fc-ended')).toBeVisible()
    const history = await Promise.all(sent.filter((r) => new URL(r.url()).searchParams.get('select') === 'delivery_date,order_lines(quantity,placed_at)')
      .map(async (r) => ({ q: new URL(r.url()).searchParams, headers: await r.allHeaders() })))
    const forTwoWeeks = history.find((h) => h.q.get('delivery_date') === `eq.${twoWeeks}`)
    expect(forTwoWeeks).toBeTruthy()
    expect(forTwoWeeks.q.get('deleted_at')).toBe('is.null')
    expect(forTwoWeeks.headers.traceparent).toMatch(TRACEPARENT)
  })
})
