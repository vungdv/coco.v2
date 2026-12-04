// The published contracts each spike sends to Supabase (docs/specs/auth, orders, row-commands; Q-REL-1, Q-MNT-1):
// GoTrue sign-in, the PostgREST orders read and RPC bodies, the apikey header and a W3C traceparent on every call.
// Against Supabase Local, so the answers are coco's real ones; the requests are recorded in the browser.
import { dayURL, expect, openApp, openCommands, row, rowResults, SIGNED_OUT, signIn, slide, stats, test } from './support/fixtures.js'
import { admin, GUEST_EMAIL, localEnv } from './support/supabase-local.js'

const TRACEPARENT = /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/

/** Every request the page sends to Supabase (REST and Auth), with its headers and JSON body. */
function recordSupabase(page) {
  const sent = []
  page.on('request', (r) => { if (r.url().startsWith(localEnv().SUPABASE_URL)) sent.push(r) })
  return async () => Promise.all(sent.map(async (r) => {
    const url = new URL(r.url())
    return { method: r.method(), path: url.pathname, search: url.search, headers: await r.allHeaders(), body: r.postDataJSON() }
  }))
}
const orderId = async (date, name) =>
  (await admin(`orders?delivery_date=eq.${date}&customer_name=eq.${encodeURIComponent(name)}&select=id`))[0].id

test.describe('Supabase contracts: signing in', () => {
  test.use(SIGNED_OUT)

  test('Given a staff user, When they sign in, Then GoTrue gets the password grant and the day\'s orders load (auth R1, orders R1)', async ({ page, day }) => {
    const requests = recordSupabase(page)
    await page.goto(dayURL(day))
    await signIn(page)
    await expect(stats(page).first()).toHaveText('3/3')
    await expect(page.getByText('Connected', { exact: true })).toBeVisible()

    const sent = await requests()
    const token = sent.find((r) => r.path === '/auth/v1/token')
    expect(token.search).toBe('?grant_type=password')
    expect(token.body).toMatchObject({ email: 'chef@example.test', password: localEnv().TEST_PASSWORD })
    const list = sent.find((r) => r.path === '/rest/v1/orders' && r.search.includes('order_lines'))
    const q = new URLSearchParams(list.search)
    expect(q.get('delivery_date')).toBe(`eq.${day}`)
    expect(q.get('deleted_at')).toBe('is.null')
    expect(q.get('select')).toContain('order_lines(id,op,quantity,requested_quantity,message,placed_at,source)')
    expect(list.headers.apikey).toBe(localEnv().SUPABASE_ANON_KEY)
    expect(list.headers.authorization).toMatch(/^Bearer /)
  })

  test('Given a wrong password, Then the form says so and stays (auth R2)', async ({ page }) => {
    await page.goto('./')
    await signIn(page, { password: 'wrong-password' })
    await expect(page.getByRole('alert')).toHaveText('Invalid email or password')
  })

  test('Given a signed-in user without the staff role, Then "no access" and no orders are read (auth R1.4)', async ({ page }) => {
    const requests = recordSupabase(page)
    await page.goto('./')
    await signIn(page, { email: GUEST_EMAIL })
    await expect(page.getByText("You don't have access.")).toBeVisible()
    expect((await requests()).some((r) => r.path === '/rest/v1/orders' && r.search.includes('order_lines'))).toBe(false)
  })
})

test.describe('Supabase contracts: commands', () => {
  test('Given orders, When one is ticked and another cancelled, Then the RPC bodies match the contract, each with a traceparent', async ({ page, day }) => {
    const requests = recordSupabase(page)
    await openApp(page, day)
    await page.getByRole('checkbox', { name: 'Mark Honey delivered' }).check()
    await expect(stats(page).first()).toHaveText('2/3')

    await openCommands(page, 'Chị Lan')
    const cancel = slide(page, 'Chị Lan').locator('.tray-btn.cancel')
    await cancel.click()
    await cancel.click()
    await expect(rowResults(page)).toContainText('Chị Lan')
    await expect(row(page, 'Chị Lan')).toHaveClass(/cancelled/) // the list refreshed over Realtime

    const sent = await requests()
    const delivered = sent.find((r) => r.path === '/rest/v1/rpc/set_delivered')
    expect(delivered.body).toEqual({ p_id: await orderId(day, 'Honey'), p_delivered: true })
    const command = sent.find((r) => r.path === '/rest/v1/rpc/apply_order_command')
    expect(command.body).toMatchObject({ p_order_id: await orderId(day, 'Chị Lan'), p_op: 'cancel', p_quantity: null })
    expect(command.body.p_command_id).toMatch(/^[0-9a-f-]{36}$/)

    const rest = sent.filter((r) => r.path.startsWith('/rest/') || r.path.startsWith('/auth/'))
    expect(rest.length).toBeGreaterThan(3)
    for (const r of rest) expect(r.headers.traceparent, `${r.method} ${r.path}`).toMatch(TRACEPARENT)
    expect(new Set(rest.map((r) => r.headers.traceparent)).size).toBe(rest.length) // one trace per request
  })
})
