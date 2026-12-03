// A stand-in for Supabase at its standard interfaces: GoTrue (/auth/v1), PostgREST (/rest/v1) and the
// Realtime websocket. It records every request, so tests can check the contract each spike sends.
export const MOCK_URL = 'https://mock.supabase.test'
const ANON = 'anon-test-key'

const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')

export function makeUser(role) {
  return { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'chef@example.test',
    app_metadata: { provider: 'email', ...(role ? { role } : {}) }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
}

function session(user) {
  const exp = Math.floor(Date.now() / 1000) + 3600
  const jwt = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: user.id, role: 'authenticated', exp, app_metadata: user.app_metadata })}.c2ln`
  return { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'refresh', user }
}

/** @param {import('@playwright/test').Page} page */
export async function mockSupabase(page, { role = 'staff', date, password = 'secret' } = {}) {
  const user = makeUser(role)
  const requests = []
  const orders = [
    { id: 'o1', customer_name: 'Honey', delivery_date: date, delivered: false, delivered_at: null, created_at: `${date}T00:15:00Z`,
      order_lines: [{ id: 'l1', op: 'add', quantity: 5, requested_quantity: 5, message: 'Em 5 suất nhé', placed_at: `${date}T00:15:00Z`, source: 'zalo' }] },
    { id: 'o2', customer_name: 'Chị Lan', delivery_date: date, delivered: false, delivered_at: null, created_at: `${date}T01:40:00Z`,
      order_lines: [{ id: 'l2', op: 'add', quantity: 2, requested_quantity: 2, message: 'Ít cay', placed_at: `${date}T01:40:00Z`, source: 'zalo' }] },
  ]
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

  await page.routeWebSocket(/\/realtime\/v1\//, () => { /* connected; no changes pushed */ })
  await page.route(`${MOCK_URL}/**`, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const body = req.postData() ? JSON.parse(req.postData()) : null
    requests.push({ method: req.method(), path: url.pathname, search: url.search, headers: req.headers(), body })
    const path = url.pathname

    if (path === '/auth/v1/token') {
      return body?.password === password ? json(route, session(user))
        : json(route, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400)
    }
    if (path === '/auth/v1/user') return json(route, user)
    if (path === '/auth/v1/logout') return route.fulfill({ status: 204 })
    if (path === '/rest/v1/orders') {
      if (url.searchParams.get('select') === 'id') return json(route, orders.map(({ id }) => ({ id })).slice(0, 1))
      return json(route, orders.filter((o) => `eq.${o.delivery_date}` === url.searchParams.get('delivery_date')))
    }
    if (path === '/rest/v1/rpc/set_delivered') {
      const o = orders.find((x) => x.id === body.p_id)
      if (o) Object.assign(o, { delivered: body.p_delivered, delivered_at: body.p_delivered ? new Date().toISOString() : null })
      return route.fulfill({ status: 204 })
    }
    if (path === '/rest/v1/rpc/apply_order_command') {
      const o = orders.find((x) => x.id === body.p_order_id)
      const total = o.order_lines.reduce((n, l) => n + l.quantity, 0)
      const delta = body.p_op === 'set' ? body.p_quantity - total : -total
      o.order_lines.push({ id: body.p_command_id, op: body.p_op, quantity: delta, requested_quantity: body.p_quantity,
        message: '', placed_at: new Date().toISOString(), source: 'staff' })
      return json(route, { status: 'created', order: { id: o.id, quantity: total + delta }, line: { quantity: delta } })
    }
    return json(route, { title: 'Not mocked', status: 404 }, 404)
  })
  return { requests, user, anonKey: ANON }
}

/** For A: config.json is read at run time, so it is pointed at the mock here. B's mock build has it built in. */
export async function pointConfigAtMock(page) {
  await page.route('**/config.json', (route) => route.fulfill({ contentType: 'application/json',
    body: JSON.stringify({ supabaseUrl: MOCK_URL, supabaseAnonKey: ANON }) }))
}
