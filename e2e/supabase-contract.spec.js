// The published contracts each spike sends to Supabase (specs/auth, orders, row-commands; app-shell R6, R7):
// GoTrue sign-in, the PostgREST orders read and RPC bodies, the apikey header and a W3C traceparent on every call.
import { expect, openCommands, slide, stats, test } from './support/fixtures.js'
import { mockSupabase, pointConfigAtMock } from './support/supabase-mock.js'

const TRACEPARENT = /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/
const todayVN = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())

async function signIn(page, password = 'secret') {
  await page.getByLabel('Email').fill('chef@example.test')
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

test.describe('Supabase contracts', () => {
  test.beforeEach(async ({ page, spike }) => { if (spike === 'a') await pointConfigAtMock(page) })

  test('Given a staff user, When they sign in, Then GoTrue gets the password grant and the day\'s orders load (auth R1, orders R1)', async ({ page, supabasePath }) => {
    const sb = await mockSupabase(page, { date: todayVN() })
    await page.goto(supabasePath)
    await signIn(page)
    await expect(stats(page).first()).toHaveText('2/2')
    await expect(page.getByText('Connected', { exact: true })).toBeVisible()

    const token = sb.requests.find((r) => r.path === '/auth/v1/token')
    expect(token.search).toBe('?grant_type=password')
    expect(token.body).toMatchObject({ email: 'chef@example.test', password: 'secret' })
    const list = sb.requests.find((r) => r.path === '/rest/v1/orders' && r.search.includes('order_lines'))
    const q = new URLSearchParams(list.search)
    expect(q.get('delivery_date')).toBe(`eq.${todayVN()}`)
    expect(q.get('deleted_at')).toBe('is.null')
    expect(q.get('select')).toContain('order_lines(id,op,quantity,requested_quantity,message,placed_at,source)')
    expect(list.headers.apikey).toBe(sb.anonKey)
    expect(list.headers.authorization).toMatch(/^Bearer /)
  })

  test('Given a wrong password, Then the form says so and stays (auth R2)', async ({ page, supabasePath }) => {
    await mockSupabase(page, { date: todayVN() })
    await page.goto(supabasePath)
    await signIn(page, 'wrong')
    await expect(page.getByRole('alert')).toHaveText('Invalid email or password')
  })

  test('Given a signed-in user without the staff role, Then "no access" and no orders are read (auth R1.2, R1.4)', async ({ page, supabasePath }) => {
    const sb = await mockSupabase(page, { date: todayVN(), role: null })
    await page.goto(supabasePath)
    await signIn(page)
    await expect(page.getByText("You don't have access.")).toBeVisible()
    expect(sb.requests.some((r) => r.path === '/rest/v1/orders' && r.search.includes('order_lines'))).toBe(false)
  })

  test('Given orders, When one is ticked and another cancelled, Then the RPC bodies match the contract, each with a traceparent', async ({ page, supabasePath }) => {
    const sb = await mockSupabase(page, { date: todayVN() })
    await page.goto(supabasePath)
    await signIn(page)
    await page.getByRole('checkbox', { name: 'Mark Honey delivered' }).check()
    await expect(stats(page).first()).toHaveText('1/2')

    await openCommands(page, 'Chị Lan')
    const cancel = slide(page, 'Chị Lan').locator('.tray-btn.cancel')
    await cancel.click()
    await cancel.click()
    // The list itself refreshes over Realtime, which this mock does not push; the demo tests cover that path.
    await expect(page.locator('.results')).toContainText('Chị Lan')

    const delivered = sb.requests.find((r) => r.path === '/rest/v1/rpc/set_delivered')
    expect(delivered.body).toEqual({ p_id: 'o1', p_delivered: true })
    const command = sb.requests.find((r) => r.path === '/rest/v1/rpc/apply_order_command')
    expect(command.body).toMatchObject({ p_order_id: 'o2', p_op: 'cancel', p_quantity: null })
    expect(command.body.p_command_id).toMatch(/^[0-9a-f-]{36}$/)

    const rest = sb.requests.filter((r) => r.path.startsWith('/rest/') || r.path.startsWith('/auth/'))
    expect(rest.length).toBeGreaterThan(3)
    for (const r of rest) expect(r.headers.traceparent, `${r.method} ${r.path}`).toMatch(TRACEPARENT)
    expect(new Set(rest.map((r) => r.headers.traceparent)).size).toBe(rest.length) // one trace per request
  })
})
